using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using YearInReview.Api.Data;
using YearInReview.Api.Models;
using YearInReview.Api.Services;

namespace YearInReview.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class ArtifactsController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly FileParserService _parser;

    public ArtifactsController(AppDbContext db, FileParserService parser)
    {
        _db = db;
        _parser = parser;
    }

    private Guid GetUserId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    public record CreateArtifactRequest(
        [Required, MaxLength(200)] string Title,
        string? SourceType,
        string? FileFormat,
        [Required] string RawContent,
        bool IsPrivate
    );

    public record UpdatePrivacyRequest(bool IsPrivate);

    public class UploadArtifactForm
    {
        [Required]
        public IFormFile File { get; set; } = default!;
        public string? SourceType { get; set; }
        public bool IsPrivate { get; set; }
    }

    private sealed record ArtifactSummaryProjection(
        Guid Id,
        string Title,
        string SourceType,
        string FileFormat,
        string ParsedSummary,
        string? DateRange,
        string DetectedMonthsJson,
        int EntryCount,
        bool IsPrivate,
        DateTime CreatedAt
    );

    private static List<string> DeserializeMonths(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<List<string>>(json) ?? [];
        }
        catch
        {
            return [];
        }
    }

    private static object ToDto(ArtifactSummaryProjection a) => new
    {
        a.Id,
        a.Title,
        a.SourceType,
        a.FileFormat,
        a.ParsedSummary,
        a.DateRange,
        detectedMonths = DeserializeMonths(a.DetectedMonthsJson),
        a.EntryCount,
        a.IsPrivate,
        a.CreatedAt
    };

    private static object ToDto(ArtifactItem a) => new
    {
        a.Id,
        a.Title,
        a.SourceType,
        a.FileFormat,
        a.ParsedSummary,
        a.DateRange,
        detectedMonths = DeserializeMonths(a.DetectedMonthsJson),
        a.EntryCount,
        a.IsPrivate,
        a.CreatedAt
    };

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        var userId = GetUserId();
        // Project only metadata & ParsedSummary to avoid pulling multi-MB RawContent out of PostgreSQL.
        var items = await _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new ArtifactSummaryProjection(
                a.Id, a.Title, a.SourceType, a.FileFormat, a.ParsedSummary,
                a.DateRange, a.DetectedMonthsJson, a.EntryCount, a.IsPrivate, a.CreatedAt))
            .ToListAsync(ct);

        var coverage = _parser.ComputeCoverageFromJson(items.Select(i => i.DetectedMonthsJson));
        return Ok(new
        {
            items = items.Select(ToDto),
            coverage
        });
    }

    [HttpPost]
    [RequestSizeLimit(FileParserService.MaxUtf8Bytes + 64 * 1024)]
    public async Task<IActionResult> Create([FromBody] CreateArtifactRequest req, CancellationToken ct)
    {
        var format = _parser.NormalizeFormat(req.FileFormat, req.Title);
        var title = _parser.SanitizeTitle(req.Title, $"artifact.{format}");
        var sourceType = _parser.DetectSourceType(req.SourceType, title, format);

        ParsedArtifactResult parsed;
        try
        {
            parsed = _parser.ParseContent(format, req.RawContent);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { error = ex.Message });
        }

        var userId = GetUserId();
        var item = new ArtifactItem
        {
            UserId = userId,
            Title = title,
            SourceType = sourceType,
            FileFormat = format,
            RawContent = req.RawContent,
            ParsedSummary = parsed.ParsedSummary,
            DateRange = parsed.DateRange,
            DetectedMonthsJson = JsonSerializer.Serialize(parsed.DetectedMonths),
            EntryCount = parsed.EntryCount,
            IsPrivate = req.IsPrivate
        };

        _db.Artifacts.Add(item);
        await MarkLatestSnapshotStaleAsync(userId, disableShare: false, ct);
        await _db.SaveChangesAsync(ct);

        return Ok(ToDto(item));
    }

    [HttpPost("upload")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(FileParserService.MaxUtf8Bytes + 64 * 1024)]
    public async Task<IActionResult> Upload([FromForm] UploadArtifactForm form, CancellationToken ct)
    {
        var file = form.File;
        if (file == null || file.Length == 0)
            return BadRequest(new { error = "Please select a non-empty CSV, JSON, or TXT file." });

        if (file.Length > FileParserService.MaxUtf8Bytes)
            return BadRequest(new { error = "File exceeds the 5 MB limit." });

        if (!_parser.IsSupportedExtension(file.FileName))
            return BadRequest(new { error = "Supported formats are CSV, JSON, and TXT." });

        string rawContent;
        using (var reader = new StreamReader(file.OpenReadStream(), Encoding.UTF8, detectEncodingFromByteOrderMarks: true))
        {
            rawContent = await reader.ReadToEndAsync(ct);
        }

        var safeTitle = _parser.SanitizeTitle(file.FileName, "uploaded.txt");
        var format = _parser.NormalizeFormat(null, safeTitle);
        var resolvedSourceType = _parser.DetectSourceType(form.SourceType, safeTitle, format);

        ParsedArtifactResult parsed;
        try
        {
            parsed = _parser.ParseContent(format, rawContent);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { error = $"{safeTitle}: {ex.Message}" });
        }

        var userId = GetUserId();
        var item = new ArtifactItem
        {
            UserId = userId,
            Title = safeTitle,
            SourceType = resolvedSourceType,
            FileFormat = format,
            RawContent = rawContent,
            ParsedSummary = parsed.ParsedSummary,
            DateRange = parsed.DateRange,
            DetectedMonthsJson = JsonSerializer.Serialize(parsed.DetectedMonths),
            EntryCount = parsed.EntryCount,
            IsPrivate = form.IsPrivate
        };

        _db.Artifacts.Add(item);
        await MarkLatestSnapshotStaleAsync(userId, disableShare: false, ct);
        await _db.SaveChangesAsync(ct);

        return Ok(ToDto(item));
    }

    [HttpPost("sample")]
    public async Task<IActionResult> LoadSampleYear(CancellationToken ct)
    {
        var userId = GetUserId();
        var existingTitles = await _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .Select(a => a.Title)
            .ToListAsync(ct);

        var samples = new[]
        {
            (
                Title: "2026_journal_notes.txt",
                SourceType: "journal",
                Format: "txt",
                IsPrivate: false,
                Content: string.Join('\n', [
                    "2026-01-14: Started the year energized. Shipped the v2 onboarding flow in 4 days.",
                    "2026-02-08: Back-to-back syncs are eating my mornings. Zero deep work before 2pm.",
                    "2026-03-19: Burned out after the Q1 launch crunch. Slept 5 hours a night for two weeks.",
                    "2026-04-22: Took a 4-day off-grid break. Came back and said no to two low-impact committees.",
                    "2026-05-15: Deep work mornings restored! Built the new analytics prototype in 6 days.",
                    "2026-09-10: Q3 planning dragged on. Felt stretched thin mentoring 3 new hires while owning delivery.",
                    "2026-10-28: Delegated the weekly ops report—instant relief and higher team ownership.",
                    "2026-11-18: Best month of the year: shipped AI search, ran 3x/week, and kept evenings free."
                ])
            ),
            (
                Title: "calendar_activity_2026.csv",
                SourceType: "calendar",
                Format: "csv",
                IsPrivate: false,
                Content: string.Join('\n', [
                    "Month,MeetingsHours,DeepWorkHours,SickOrExhaustedDays,ShippedMilestones",
                    "Jan,42,88,0,2",
                    "Feb,68,54,1,1",
                    "Mar,84,36,4,2",
                    "Apr,38,72,1,1",
                    "May,40,92,0,3",
                    "Jun,52,70,1,2",
                    "Sep,76,44,3,1",
                    "Oct,48,78,0,2",
                    "Nov,36,96,0,3"
                ])
            ),
            (
                Title: "team_retrospectives.json",
                SourceType: "retro",
                Format: "json",
                IsPrivate: false,
                Content: JsonSerializer.Serialize(new
                {
                    team = "Core Product",
                    retrospectives = new[]
                    {
                        new { quarter = "Q1", win = "Shipped v2 onboarding", pain = "Too many unscheduled stakeholder requests in March" },
                        new { quarter = "Q2", win = "Protected 9am-12pm focus blocks", pain = "June scope creep on reporting" },
                        new { quarter = "Q3", win = "Onboarded 3 engineers", pain = "Lack of clear delegation until October" }
                    }
                }, new JsonSerializerOptions { WriteIndented = true })
            ),
            (
                Title: "private_health_expenses.csv",
                SourceType: "csv",
                Format: "csv",
                IsPrivate: true,
                Content: string.Join('\n', [
                    "Date,Category,Note,CostUSD",
                    "2026-03-21,Therapy,Stress & burnout recovery session,180",
                    "2026-06-12,Medical,Migraine checkup after late-night releases,240",
                    "2026-09-18,Personal,Family emergency travel,650"
                ])
            )
        };

        var added = 0;
        foreach (var s in samples)
        {
            if (existingTitles.Contains(s.Title, StringComparer.OrdinalIgnoreCase))
                continue;

            var parsed = _parser.ParseContent(s.Format, s.Content);
            _db.Artifacts.Add(new ArtifactItem
            {
                UserId = userId,
                Title = s.Title,
                SourceType = s.SourceType,
                FileFormat = s.Format,
                RawContent = s.Content,
                ParsedSummary = parsed.ParsedSummary,
                DateRange = parsed.DateRange,
                DetectedMonthsJson = JsonSerializer.Serialize(parsed.DetectedMonths),
                EntryCount = parsed.EntryCount,
                IsPrivate = s.IsPrivate
            });
            added++;
        }

        if (added > 0)
        {
            await MarkLatestSnapshotStaleAsync(userId, disableShare: false, ct);
            await _db.SaveChangesAsync(ct);
        }

        var allItems = await _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .OrderByDescending(a => a.CreatedAt)
            .Select(a => new ArtifactSummaryProjection(
                a.Id, a.Title, a.SourceType, a.FileFormat, a.ParsedSummary,
                a.DateRange, a.DetectedMonthsJson, a.EntryCount, a.IsPrivate, a.CreatedAt))
            .ToListAsync(ct);

        return Ok(new
        {
            added,
            items = allItems.Select(ToDto),
            coverage = _parser.ComputeCoverageFromJson(allItems.Select(i => i.DetectedMonthsJson))
        });
    }

    [HttpPatch("{id}/privacy")]
    public async Task<IActionResult> TogglePrivacy(Guid id, [FromBody] UpdatePrivacyRequest req, CancellationToken ct)
    {
        var userId = GetUserId();
        var item = await _db.Artifacts.FirstOrDefaultAsync(a => a.Id == id && a.UserId == userId, ct);
        if (item == null) return NotFound(new { error = "Artifact not found." });

        var becamePrivate = !item.IsPrivate && req.IsPrivate;
        item.IsPrivate = req.IsPrivate;

        var snapshots = await _db.Analyses
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.UpdatedAt)
            .ToListAsync(ct);

        var latest = snapshots.FirstOrDefault();
        if (latest != null)
        {
            latest.StoryIsStale = true;
            latest.UpdatedAt = DateTime.UtcNow;
        }
        if (becamePrivate)
        {
            // Defense-in-depth: revoke and clear tokens on every snapshot when any item becomes private.
            foreach (var snap in snapshots.Where(s => s.ShareEnabled || s.ShareToken != null))
            {
                snap.ShareEnabled = false;
                snap.ShareToken = null;
                snap.UpdatedAt = DateTime.UtcNow;
            }
        }

        await _db.SaveChangesAsync(ct);
        return Ok(new
        {
            item = ToDto(item),
            storyIsStale = latest?.StoryIsStale ?? false,
            shareEnabled = latest?.ShareEnabled ?? false
        });
    }

    [HttpDelete("{id}")]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        var userId = GetUserId();
        var item = await _db.Artifacts.FirstOrDefaultAsync(a => a.Id == id && a.UserId == userId, ct);
        if (item == null) return NotFound(new { error = "Artifact not found." });

        var wasPublic = !item.IsPrivate;
        _db.Artifacts.Remove(item);
        await MarkLatestSnapshotStaleAsync(userId, disableShare: wasPublic, ct);
        await _db.SaveChangesAsync(ct);

        return NoContent();
    }

    private async Task MarkLatestSnapshotStaleAsync(Guid userId, bool disableShare, CancellationToken ct)
    {
        var snapshots = await _db.Analyses
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.UpdatedAt)
            .ToListAsync(ct);

        var latest = snapshots.FirstOrDefault();
        if (latest != null)
        {
            latest.AnalysisIsStale = true;
            latest.PlanIsStale = true;
            latest.StoryIsStale = true;
            latest.UpdatedAt = DateTime.UtcNow;
        }
        if (disableShare)
        {
            foreach (var snap in snapshots.Where(s => s.ShareEnabled || s.ShareToken != null))
            {
                snap.ShareEnabled = false;
                snap.ShareToken = null;
                snap.UpdatedAt = DateTime.UtcNow;
            }
        }
    }
}
