using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using YearInReview.Api.Data;
using YearInReview.Api.Models;
using YearInReview.Api.Services;

namespace YearInReview.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class AnalysisController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly GeminiService _gemini;
    private readonly FileParserService _parser;

    public AnalysisController(AppDbContext db, GeminiService gemini, FileParserService parser)
    {
        _db = db;
        _gemini = gemini;
        _parser = parser;
    }

    private Guid GetUserId() => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private string? GetGeminiKeyOverride(string? bodyKey = null)
    {
        if (Request.Headers.TryGetValue("X-Gemini-Api-Key", out var headerVal) &&
            !string.IsNullOrWhiteSpace(headerVal.ToString()))
        {
            return headerVal.ToString().Trim();
        }
        return string.IsNullOrWhiteSpace(bodyKey) ? null : bodyKey.Trim();
    }

    public record AskRequest(
        [Required, MaxLength(2000)] string Question,
        [MaxLength(GeminiService.MaxApiKeyLength)] string? GeminiApiKey
    );

    public record ReshapeRequest(
        [Required, MaxLength(32)] string Section,
        [Required, MaxLength(64)] string InsightId,
        [Required, MaxLength(2000)] string Feedback,
        [MaxLength(GeminiService.MaxApiKeyLength)] string? GeminiApiKey
    );

    public record OptionalKeyRequest(
        [MaxLength(GeminiService.MaxApiKeyLength)] string? GeminiApiKey
    );

    private static object SerializeFlags(AnalysisSnapshot s) => new
    {
        analysisIsStale = s.AnalysisIsStale,
        planIsStale = s.PlanIsStale,
        storyIsStale = s.StoryIsStale,
        shareToken = s.ShareEnabled ? s.ShareToken : null,
        shareEnabled = s.ShareEnabled
    };

    private static object MessageToDto(ConversationMessage m) => new
    {
        id = m.Id,
        role = m.Role,
        content = m.Content,
        citations = AnalysisJsonService.TryParseNode(m.CitationsJson) ?? new JsonArray(),
        reshaped = m.Reshaped,
        targetInsightId = m.TargetInsightId,
        createdAt = m.CreatedAt
    };

    private Task<List<ArtifactPromptItem>> LoadArtifactPromptItemsAsync(Guid userId, bool publicOnly, CancellationToken ct)
    {
        var query = _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId);

        if (publicOnly)
            query = query.Where(a => !a.IsPrivate);

        return query
            .OrderBy(a => a.CreatedAt)
            .Select(a => new ArtifactPromptItem(a.Title, a.SourceType, a.FileFormat, a.ParsedSummary, a.DateRange, a.IsPrivate))
            .ToListAsync(ct);
    }

    [HttpGet("latest")]
    public async Task<IActionResult> GetLatest(CancellationToken ct)
    {
        var userId = GetUserId();
        var detectedMonthsList = await _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .Select(a => a.DetectedMonthsJson)
            .ToListAsync(ct);

        var coverage = _parser.ComputeCoverageFromJson(detectedMonthsList);
        var snapshot = await _db.Analyses
            .AsNoTracking()
            .Include(s => s.Messages.OrderBy(m => m.CreatedAt))
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync(ct);

        if (snapshot == null)
        {
            return Ok(new
            {
                hasAnalysis = false,
                coverage,
                geminiServerConfigured = _gemini.HasServerApiKey()
            });
        }

        return Ok(new
        {
            hasAnalysis = true,
            snapshotId = snapshot.Id,
            analysis = AnalysisJsonService.TryParseNode(snapshot.AnalysisJson),
            plan = AnalysisJsonService.TryParseNode(snapshot.PlanJson),
            story = snapshot.StoryMarkdown == null
                ? null
                : new
                {
                    storyMarkdown = snapshot.StoryMarkdown,
                    excludedPrivateCount = snapshot.StoryExcludedPrivateCount,
                    includedPublicCount = snapshot.StoryIncludedPublicCount,
                    shareToken = snapshot.ShareEnabled ? snapshot.ShareToken : null,
                    shareEnabled = snapshot.ShareEnabled
                },
            messages = snapshot.Messages.Select(MessageToDto),
            flags = SerializeFlags(snapshot),
            coverage,
            updatedAt = snapshot.UpdatedAt,
            geminiServerConfigured = _gemini.HasServerApiKey()
        });
    }

    [EnableRateLimiting("ai")]
    [HttpPost("run")]
    public async Task<IActionResult> RunAnalysis([FromBody] OptionalKeyRequest? req, CancellationToken ct)
    {
        var userId = GetUserId();
        var artifacts = await _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .OrderBy(a => a.CreatedAt)
            .Select(a => new
            {
                Prompt = new ArtifactPromptItem(a.Title, a.SourceType, a.FileFormat, a.ParsedSummary, a.DateRange, a.IsPrivate),
                a.DetectedMonthsJson
            })
            .ToListAsync(ct);

        if (artifacts.Count == 0)
            return BadRequest(new { error = "Upload or add at least one artifact first." });

        var coverage = _parser.ComputeCoverageFromJson(artifacts.Select(a => a.DetectedMonthsJson));
        var prompt = _gemini.BuildAnalysisPrompt(artifacts.Select(a => a.Prompt), coverage);

        string analysisJson;
        try
        {
            var rawJson = await _gemini.CallGeminiAsync(prompt, GetGeminiKeyOverride(req?.GeminiApiKey), expectJson: true, ct: ct);
            analysisJson = AnalysisJsonService.NormalizeAnalysisJson(rawJson, coverage);
        }
        catch (GeminiConfigurationException ex)
        {
            return BadRequest(new { code = "GEMINI_API_KEY_MISSING", error = ex.Message });
        }
        catch (GeminiUpstreamException ex)
        {
            return StatusCode(502, new { code = "GEMINI_API_ERROR", error = ex.Message });
        }

        var snapshot = new AnalysisSnapshot
        {
            UserId = userId,
            AnalysisJson = analysisJson,
            AnalysisIsStale = false,
            PlanIsStale = false,
            StoryIsStale = false,
            UpdatedAt = DateTime.UtcNow
        };

        _db.Analyses.Add(snapshot);
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            snapshotId = snapshot.Id,
            analysis = AnalysisJsonService.TryParseNode(snapshot.AnalysisJson),
            coverage,
            flags = SerializeFlags(snapshot),
            updatedAt = snapshot.UpdatedAt
        });
    }

    [EnableRateLimiting("ai")]
    [HttpPost("ask")]
    public async Task<IActionResult> Ask([FromBody] AskRequest req, CancellationToken ct)
    {
        var question = req.Question.Trim();
        if (string.IsNullOrEmpty(question))
            return BadRequest(new { error = "Please enter a question." });

        var userId = GetUserId();
        var snapshot = await GetLatestSnapshotTrackedAsync(userId, ct);
        if (snapshot == null)
            return BadRequest(new { error = "Run your Year-in-Review analysis before asking questions." });

        var artifacts = await LoadArtifactPromptItemsAsync(userId, publicOnly: false, ct);
        var recentMessages = await _db.Messages
            .AsNoTracking()
            .Where(m => m.AnalysisSnapshotId == snapshot.Id)
            .OrderByDescending(m => m.CreatedAt)
            .Take(8)
            .OrderBy(m => m.CreatedAt)
            .Select(m => new { m.Role, m.Content })
            .ToListAsync(ct);

        var prompt = _gemini.BuildAskPrompt(
            question,
            snapshot.AnalysisJson,
            artifacts,
            recentMessages.Select(m => (m.Role, m.Content)));

        string rawResult;
        try
        {
            rawResult = await _gemini.CallGeminiAsync(prompt, GetGeminiKeyOverride(req.GeminiApiKey), expectJson: true, ct: ct);
        }
        catch (GeminiConfigurationException ex)
        {
            return BadRequest(new { code = "GEMINI_API_KEY_MISSING", error = ex.Message });
        }
        catch (GeminiUpstreamException ex)
        {
            return StatusCode(502, new { code = "GEMINI_API_ERROR", error = ex.Message });
        }

        var resultObj = AnalysisJsonService.TryParseObject(rawResult);
        if (resultObj == null)
            return StatusCode(502, new { code = "GEMINI_API_ERROR", error = "Gemini returned an unexpected response format." });

        var answer = AnalysisJsonService.GetStringOrNull(resultObj, "answer")?.Trim() ?? "I could not generate an answer.";
        var citationsJson = resultObj["citations"] is JsonArray citationsArr ? citationsArr.ToJsonString() : "[]";
        var reshapedRequested = AnalysisJsonService.GetBool(resultObj, "reshaped");
        var updatedSummary = AnalysisJsonService.GetStringOrNull(resultObj, "updatedSummary");
        var updatedInsight = resultObj["updatedInsight"] as JsonObject;
        var updatedNote = AnalysisJsonService.GetStringOrNull(resultObj, "updatedNote");

        var reshapedApplied = false;
        if (reshapedRequested)
        {
            reshapedApplied = AnalysisJsonService.ApplyReshapeToSnapshot(
                snapshot,
                updatedSummary,
                updatedInsight,
                updatedNote ?? question);
        }

        var userMsg = new ConversationMessage
        {
            UserId = userId,
            AnalysisSnapshotId = snapshot.Id,
            Role = "user",
            Content = question,
            CitationsJson = "[]",
            Reshaped = false
        };

        var assistantMsg = new ConversationMessage
        {
            UserId = userId,
            AnalysisSnapshotId = snapshot.Id,
            Role = "assistant",
            Content = answer,
            CitationsJson = citationsJson,
            Reshaped = reshapedApplied,
            TargetInsightId = reshapedApplied ? AnalysisJsonService.GetStringOrNull(updatedInsight, "id") : null
        };

        _db.Messages.AddRange(userMsg, assistantMsg);
        snapshot.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            userMessage = MessageToDto(userMsg),
            assistantMessage = MessageToDto(assistantMsg),
            reshaped = reshapedApplied,
            updatedNote,
            analysis = AnalysisJsonService.TryParseNode(snapshot.AnalysisJson),
            flags = SerializeFlags(snapshot)
        });
    }

    [EnableRateLimiting("ai")]
    [HttpPost("reshape")]
    public async Task<IActionResult> ReshapeInsight([FromBody] ReshapeRequest req, CancellationToken ct)
    {
        if (!AnalysisJsonService.IsAllowedSection(req.Section))
            return BadRequest(new { error = "Section must be patterns, turningPoints, or blindSpots." });

        var feedback = req.Feedback.Trim();
        if (string.IsNullOrEmpty(feedback))
            return BadRequest(new { error = "Please provide feedback or new context." });

        var userId = GetUserId();
        var snapshot = await GetLatestSnapshotTrackedAsync(userId, ct);
        if (snapshot == null)
            return BadRequest(new { error = "Run your analysis before reshaping an insight." });

        var analysisRoot = AnalysisJsonService.TryParseObject(snapshot.AnalysisJson);
        var sectionArr = analysisRoot?[req.Section] as JsonArray;
        var exists = sectionArr?.Any(n => AnalysisJsonService.GetStringOrNull(n as JsonObject, "id") == req.InsightId) ?? false;
        if (!exists)
            return NotFound(new { error = "Target insight not found in current analysis." });

        var artifacts = await LoadArtifactPromptItemsAsync(userId, publicOnly: false, ct);
        var prompt = _gemini.BuildReshapeInsightPrompt(req.Section, req.InsightId, feedback, snapshot.AnalysisJson, artifacts);

        string rawResult;
        try
        {
            rawResult = await _gemini.CallGeminiAsync(prompt, GetGeminiKeyOverride(req.GeminiApiKey), expectJson: true, ct: ct);
        }
        catch (GeminiConfigurationException ex)
        {
            return BadRequest(new { code = "GEMINI_API_KEY_MISSING", error = ex.Message });
        }
        catch (GeminiUpstreamException ex)
        {
            return StatusCode(502, new { code = "GEMINI_API_ERROR", error = ex.Message });
        }

        var resultObj = AnalysisJsonService.TryParseObject(rawResult);
        if (resultObj == null)
            return StatusCode(502, new { code = "GEMINI_API_ERROR", error = "Gemini returned an unexpected response format." });

        var answer = AnalysisJsonService.GetStringOrNull(resultObj, "answer")?.Trim() ?? "Insight updated based on your context.";
        var updatedSummary = AnalysisJsonService.GetStringOrNull(resultObj, "updatedSummary");
        var updatedInsight = resultObj["updatedInsight"] as JsonObject ?? new JsonObject();
        updatedInsight["section"] = req.Section;
        updatedInsight["id"] = req.InsightId;
        var citationsJson = resultObj["citations"] is JsonArray citationsArr ? citationsArr.ToJsonString() : "[]";

        AnalysisJsonService.ApplyReshapeToSnapshot(snapshot, updatedSummary, updatedInsight, feedback);

        var userMsg = new ConversationMessage
        {
            UserId = userId,
            AnalysisSnapshotId = snapshot.Id,
            Role = "user",
            Content = $"[Challenge on {req.InsightId}] {feedback}",
            CitationsJson = "[]",
            TargetInsightId = req.InsightId
        };
        var assistantMsg = new ConversationMessage
        {
            UserId = userId,
            AnalysisSnapshotId = snapshot.Id,
            Role = "assistant",
            Content = answer,
            CitationsJson = citationsJson,
            Reshaped = true,
            TargetInsightId = req.InsightId
        };

        _db.Messages.AddRange(userMsg, assistantMsg);
        snapshot.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            userMessage = MessageToDto(userMsg),
            assistantMessage = MessageToDto(assistantMsg),
            analysis = AnalysisJsonService.TryParseNode(snapshot.AnalysisJson),
            flags = SerializeFlags(snapshot)
        });
    }

    [EnableRateLimiting("ai")]
    [HttpPost("plan")]
    public async Task<IActionResult> GeneratePlan([FromBody] OptionalKeyRequest? req, CancellationToken ct)
    {
        var userId = GetUserId();
        var snapshot = await GetLatestSnapshotTrackedAsync(userId, ct);
        if (snapshot == null)
            return BadRequest(new { error = "Run your analysis before generating a plan." });

        var artifacts = await _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId)
            .OrderBy(a => a.CreatedAt)
            .Select(a => new ArtifactPromptItem(a.Title, a.SourceType, a.FileFormat, string.Empty, a.DateRange, a.IsPrivate))
            .ToListAsync(ct);

        var prompt = _gemini.BuildPlanPrompt(snapshot.AnalysisJson, artifacts);

        string planJson;
        try
        {
            var rawJson = await _gemini.CallGeminiAsync(prompt, GetGeminiKeyOverride(req?.GeminiApiKey), expectJson: true, ct: ct);
            planJson = AnalysisJsonService.NormalizePlanJson(rawJson);
        }
        catch (GeminiConfigurationException ex)
        {
            return BadRequest(new { code = "GEMINI_API_KEY_MISSING", error = ex.Message });
        }
        catch (GeminiUpstreamException ex)
        {
            return StatusCode(502, new { code = "GEMINI_API_ERROR", error = ex.Message });
        }

        snapshot.PlanJson = planJson;
        snapshot.PlanIsStale = false;
        snapshot.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            plan = AnalysisJsonService.TryParseNode(snapshot.PlanJson),
            flags = SerializeFlags(snapshot)
        });
    }

    [EnableRateLimiting("ai")]
    [HttpPost("story")]
    public async Task<IActionResult> GenerateStory([FromBody] OptionalKeyRequest? req, CancellationToken ct)
    {
        var userId = GetUserId();
        var snapshot = await GetLatestSnapshotTrackedAsync(userId, ct);
        if (snapshot == null)
            return BadRequest(new { error = "Run your analysis before generating a shareable story." });

        // STRICT PRIVACY BOUNDARY: Only public artifacts are queried & sent to Gemini.
        // We intentionally do NOT send AnalysisJson here because it may include private artifacts.
        var publicArtifacts = await LoadArtifactPromptItemsAsync(userId, publicOnly: true, ct);
        var privateTitles = await _db.Artifacts
            .AsNoTracking()
            .Where(a => a.UserId == userId && a.IsPrivate)
            .Select(a => a.Title)
            .ToListAsync(ct);

        if (publicArtifacts.Count == 0)
        {
            return BadRequest(new
            {
                code = "NO_PUBLIC_ARTIFACTS",
                error = "All uploaded artifacts are marked private. Mark at least one artifact public to generate a shareable story."
            });
        }

        var prompt = _gemini.BuildPrivacySafeStoryPrompt(publicArtifacts);

        string markdown;
        try
        {
            markdown = await _gemini.CallGeminiAsync(prompt, GetGeminiKeyOverride(req?.GeminiApiKey), expectJson: false, temperature: 0.45, ct: ct);
        }
        catch (GeminiConfigurationException ex)
        {
            return BadRequest(new { code = "GEMINI_API_KEY_MISSING", error = ex.Message });
        }
        catch (GeminiUpstreamException ex)
        {
            return StatusCode(502, new { code = "GEMINI_API_ERROR", error = ex.Message });
        }

        // Defense-in-depth: scrub any accidental mention of private artifact titles or stems.
        markdown = AnalysisJsonService.RedactPrivateReferences(markdown, privateTitles);

        snapshot.StoryMarkdown = markdown;
        snapshot.StoryExcludedPrivateCount = privateTitles.Count;
        snapshot.StoryIncludedPublicCount = publicArtifacts.Count;
        snapshot.ShareToken = GenerateShareToken();
        snapshot.ShareEnabled = true;
        snapshot.StoryIsStale = false;
        snapshot.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync(ct);

        return Ok(new
        {
            storyMarkdown = snapshot.StoryMarkdown,
            excludedPrivateCount = snapshot.StoryExcludedPrivateCount,
            includedPublicCount = snapshot.StoryIncludedPublicCount,
            shareToken = snapshot.ShareToken,
            shareEnabled = snapshot.ShareEnabled,
            flags = SerializeFlags(snapshot)
        });
    }

    [HttpDelete("share")]
    public async Task<IActionResult> DisableShareLink(CancellationToken ct)
    {
        var userId = GetUserId();
        var snapshot = await GetLatestSnapshotTrackedAsync(userId, ct);
        if (snapshot == null)
            return NotFound(new { error = "No analysis snapshot found." });

        snapshot.ShareEnabled = false;
        snapshot.ShareToken = null;
        snapshot.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync(ct);

        return Ok(new { flags = SerializeFlags(snapshot) });
    }

    [AllowAnonymous]
    [EnableRateLimiting("public-share")]
    [HttpGet("share/{token}")]
    public async Task<IActionResult> GetSharedStory(string token, CancellationToken ct)
    {
        if (!AnalysisJsonService.IsValidShareToken(token))
            return NotFound(new { error = "This shared story link is invalid or has been disabled by its owner." });

        var snapshot = await _db.Analyses
            .AsNoTracking()
            .Where(s => s.ShareEnabled && s.ShareToken == token)
            .Select(s => new
            {
                s.StoryMarkdown,
                s.StoryExcludedPrivateCount,
                s.StoryIncludedPublicCount,
                s.UpdatedAt
            })
            .FirstOrDefaultAsync(ct);

        if (snapshot == null || string.IsNullOrWhiteSpace(snapshot.StoryMarkdown))
            return NotFound(new { error = "This shared story link is invalid or has been disabled by its owner." });

        return Ok(new
        {
            storyMarkdown = snapshot.StoryMarkdown,
            excludedPrivateCount = snapshot.StoryExcludedPrivateCount,
            includedPublicCount = snapshot.StoryIncludedPublicCount,
            updatedAt = snapshot.UpdatedAt
        });
    }

    private Task<AnalysisSnapshot?> GetLatestSnapshotTrackedAsync(Guid userId, CancellationToken ct)
        => _db.Analyses
            .Where(s => s.UserId == userId)
            .OrderByDescending(s => s.UpdatedAt)
            .FirstOrDefaultAsync(ct);

    private static string GenerateShareToken()
    {
        var bytes = RandomNumberGenerator.GetBytes(24);
        return Convert.ToBase64String(bytes).Replace("+", "-").Replace("/", "_").TrimEnd('=');
    }
}
