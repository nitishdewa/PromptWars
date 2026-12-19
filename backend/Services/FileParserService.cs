using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using CsvHelper;
using CsvHelper.Configuration;
using YearInReview.Api.Models;

namespace YearInReview.Api.Services;

public record ParsedArtifactResult(
    string ParsedSummary,
    string? DateRange,
    List<string> DetectedMonths,
    int EntryCount
);

public record MonthCoverageSummary(
    Dictionary<string, int> MonthCounts,
    List<string> StrongMonths,
    List<string> ThinMonths,
    List<string> MissingMonths
);

public record ArtifactPromptItem(
    string Title,
    string SourceType,
    string FileFormat,
    string ParsedSummary,
    string? DateRange,
    bool IsPrivate
);

public partial class FileParserService
{
    public const int MaxUtf8Bytes = 5 * 1024 * 1024;
    private const int MaxCsvRows = 50_000;
    private const int MaxCsvColumns = 200;
    private const int MaxPreviewRows = 50;
    private const int MaxTextPreviewChars = 6000;

    private static readonly string[] OrderedMonths =
        ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

    private static readonly Dictionary<string, string> MonthLookup = new(StringComparer.OrdinalIgnoreCase)
    {
        ["jan"] = "Jan", ["january"] = "Jan", ["01"] = "Jan", ["1"] = "Jan",
        ["feb"] = "Feb", ["february"] = "Feb", ["02"] = "Feb", ["2"] = "Feb",
        ["mar"] = "Mar", ["march"] = "Mar", ["03"] = "Mar", ["3"] = "Mar",
        ["apr"] = "Apr", ["april"] = "Apr", ["04"] = "Apr", ["4"] = "Apr",
        ["may"] = "May", ["05"] = "May", ["5"] = "May",
        ["jun"] = "Jun", ["june"] = "Jun", ["06"] = "Jun", ["6"] = "Jun",
        ["jul"] = "Jul", ["july"] = "Jul", ["07"] = "Jul", ["7"] = "Jul",
        ["aug"] = "Aug", ["august"] = "Aug", ["08"] = "Aug", ["8"] = "Aug",
        ["sep"] = "Sep", ["sept"] = "Sep", ["september"] = "Sep", ["09"] = "Sep", ["9"] = "Sep",
        ["oct"] = "Oct", ["october"] = "Oct", ["10"] = "Oct",
        ["nov"] = "Nov", ["november"] = "Nov", ["11"] = "Nov",
        ["dec"] = "Dec", ["december"] = "Dec", ["12"] = "Dec",
    };

    private static readonly Dictionary<string, string[]> QuarterMonths = new(StringComparer.OrdinalIgnoreCase)
    {
        ["Q1"] = ["Jan", "Feb", "Mar"],
        ["Q2"] = ["Apr", "May", "Jun"],
        ["Q3"] = ["Jul", "Aug", "Sep"],
        ["Q4"] = ["Oct", "Nov", "Dec"]
    };

    [GeneratedRegex(@"\b(20\d{2})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?\b")]
    private static partial Regex IsoDateRegex();

    [GeneratedRegex(@"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b", RegexOptions.IgnoreCase)]
    private static partial Regex MonthNameRegex();

    [GeneratedRegex(@"\b(Q[1-4])\b", RegexOptions.IgnoreCase)]
    private static partial Regex QuarterRegex();

    public bool IsSupportedExtension(string? fileName)
    {
        if (string.IsNullOrWhiteSpace(fileName)) return false;
        var ext = Path.GetExtension(fileName).ToLowerInvariant();
        return ext is ".csv" or ".json" or ".txt";
    }

    public string SanitizeTitle(string? rawTitle, string fallback = "artifact.txt")
    {
        var baseName = string.IsNullOrWhiteSpace(rawTitle) ? fallback : rawTitle.Trim();
        // Strip any directory traversal components and control characters.
        baseName = baseName.Replace('\\', '/');
        baseName = Path.GetFileName(baseName);
        var cleaned = new string(baseName.Where(c => !char.IsControl(c)).ToArray()).Trim();
        if (string.IsNullOrWhiteSpace(cleaned)) return fallback;
        return cleaned.Length > 200 ? cleaned[..200] : cleaned;
    }

    public string NormalizeFormat(string? fileFormat, string? fileName = null)
    {
        var raw = (fileFormat ?? string.Empty).Trim().ToLowerInvariant().TrimStart('.');
        if (raw is "csv" or "json" or "txt") return raw;

        if (!string.IsNullOrWhiteSpace(fileName))
        {
            var ext = Path.GetExtension(fileName).TrimStart('.').ToLowerInvariant();
            if (ext is "csv" or "json" or "txt") return ext;
        }
        return "txt";
    }

    public string DetectSourceType(string? sourceType, string? title, string format)
    {
        var normalized = (sourceType ?? string.Empty).Trim().ToLowerInvariant();
        if (normalized is "journal" or "calendar" or "csv" or "project_log" or "retro")
            return normalized;

        var name = (title ?? string.Empty).ToLowerInvariant();
        if (name.Contains("calendar") || name.Contains("schedule") || name.Contains("meeting")) return "calendar";
        if (name.Contains("retro")) return "retro";
        if (name.Contains("log") || name.Contains("project") || name.Contains("sprint")) return "project_log";
        if (name.Contains("expense") || name.Contains("budget") || name.Contains("activity") || format == "csv") return "csv";
        if (format == "json") return "retro";
        return "journal";
    }

    public ParsedArtifactResult ParseContent(string fileFormat, string rawContent)
    {
        if (rawContent == null)
            throw new ArgumentException("Artifact content cannot be empty.");

        if (rawContent.Contains('\0'))
            throw new ArgumentException("Binary content is not supported. Please provide plain text CSV, JSON, or TXT data.");

        if (Encoding.UTF8.GetByteCount(rawContent) > MaxUtf8Bytes)
            throw new ArgumentException("Artifact content exceeds the 5 MB limit.");

        var content = rawContent.Trim();
        if (string.IsNullOrEmpty(content))
            throw new ArgumentException("Artifact content cannot be empty.");

        var format = NormalizeFormat(fileFormat);
        return format switch
        {
            "csv" => ParseCsv(content),
            "json" => ParseJson(content),
            _ => ParseTxt(content)
        };
    }

    private ParsedArtifactResult ParseCsv(string rawContent)
    {
        var config = new CsvConfiguration(CultureInfo.InvariantCulture)
        {
            HasHeaderRecord = true,
            MissingFieldFound = null,
            BadDataFound = null,
            TrimOptions = TrimOptions.Trim,
            IgnoreBlankLines = true
        };

        using var reader = new StringReader(rawContent);
        using var csv = new CsvReader(reader, config);

        var headers = new List<string>();
        var previewRows = new List<string>();
        var numericSums = new Dictionary<string, double>();
        var numericCounts = new Dictionary<string, int>();
        var detectedMonths = new HashSet<string>();
        int count = 0;

        if (!csv.Read())
            throw new ArgumentException("CSV file appears empty.");

        csv.ReadHeader();
        if (csv.HeaderRecord != null)
            headers.AddRange(csv.HeaderRecord.Select(h => h.Trim()));

        if (headers.Count == 0 || headers.All(string.IsNullOrEmpty))
            throw new ArgumentException("CSV header row is missing.");

        if (headers.Count > MaxCsvColumns)
            throw new ArgumentException($"CSV exceeds the maximum supported column count ({MaxCsvColumns}).");

        while (csv.Read())
        {
            count++;
            if (count > MaxCsvRows)
                throw new ArgumentException($"CSV exceeds the maximum supported row count ({MaxCsvRows}).");

            var fields = new List<string>(headers.Count);
            for (int i = 0; i < headers.Count; i++)
            {
                var header = headers[i];
                var val = csv.GetField(i)?.Trim() ?? string.Empty;
                if (count <= MaxPreviewRows)
                    fields.Add($"{header}: {val}");

                var isMonthColumn = header.Contains("month", StringComparison.OrdinalIgnoreCase);
                if (isMonthColumn && val.Length > 0)
                {
                    ExtractMonthsFromText(val, detectedMonths, allowShortMonthNumber: true);
                }
                else if (double.TryParse(val, NumberStyles.Float | NumberStyles.AllowThousands, CultureInfo.InvariantCulture, out var num) &&
                         double.IsFinite(num))
                {
                    numericSums[header] = numericSums.GetValueOrDefault(header) + num;
                    numericCounts[header] = numericCounts.GetValueOrDefault(header) + 1;
                }
                else if (val.Length > 0)
                {
                    ExtractMonthsFromText(val, detectedMonths, allowShortMonthNumber: false);
                }
            }

            if (count <= MaxPreviewRows)
                previewRows.Add(string.Join(" | ", fields));
        }

        if (count == 0)
            throw new ArgumentException("CSV contains headers but no data rows.");

        var summary = new StringBuilder();
        summary.AppendLine($"CSV Dataset ({count} rows, columns: {string.Join(", ", headers)})");

        if (numericSums.Count > 0)
        {
            var stats = numericSums.Select(kv =>
            {
                var c = numericCounts[kv.Key];
                var avg = c > 0 ? kv.Value / c : 0;
                return $"{kv.Key}: sum={kv.Value:0.##}, avg={avg:0.##} (n={c})";
            });
            summary.AppendLine($"Numeric Totals: {string.Join("; ", stats)}");
        }

        foreach (var r in previewRows)
            summary.AppendLine(r);

        if (count > MaxPreviewRows)
            summary.AppendLine($"... ({count - MaxPreviewRows} additional rows included in numeric totals above)");

        var orderedMonths = OrderMonths(detectedMonths);
        return new ParsedArtifactResult(summary.ToString().Trim(), BuildDateRange(orderedMonths), orderedMonths, count);
    }

    private ParsedArtifactResult ParseJson(string rawContent)
    {
        try
        {
            using var doc = JsonDocument.Parse(rawContent, new JsonDocumentOptions { MaxDepth = 64 });
            var root = doc.RootElement;
            int entryCount = CountJsonEntries(root);
            var pretty = JsonSerializer.Serialize(root, new JsonSerializerOptions { WriteIndented = true });
            var detectedMonths = new HashSet<string>();
            ExtractMonthsFromText(pretty, detectedMonths);

            var preview = pretty.Length > MaxTextPreviewChars
                ? pretty[..MaxTextPreviewChars] + "\n... (truncated for prompt budget)"
                : pretty;

            var summary = $"JSON Document ({root.ValueKind}, {entryCount} entries):\n{preview}";
            var orderedMonths = OrderMonths(detectedMonths);
            return new ParsedArtifactResult(summary, BuildDateRange(orderedMonths), orderedMonths, entryCount);
        }
        catch (JsonException ex)
        {
            throw new ArgumentException($"Invalid JSON format: {ex.Message}");
        }
    }

    private ParsedArtifactResult ParseTxt(string rawContent)
    {
        var lines = rawContent
            .Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries)
            .Select(l => l.Trim())
            .Where(l => l.Length > 0)
            .ToList();

        var detectedMonths = new HashSet<string>();
        foreach (var line in lines)
            ExtractMonthsFromText(line, detectedMonths);

        var preview = rawContent.Length > MaxTextPreviewChars
            ? rawContent[..MaxTextPreviewChars] + "\n... (truncated for prompt budget)"
            : rawContent;

        var summary = $"Text/Notes ({lines.Count} non-empty lines):\n{preview}";
        var orderedMonths = OrderMonths(detectedMonths);
        return new ParsedArtifactResult(summary, BuildDateRange(orderedMonths), orderedMonths, lines.Count);
    }

    public MonthCoverageSummary ComputeCoverage(IEnumerable<ArtifactItem> artifacts)
        => ComputeCoverageFromJson(artifacts.Select(a => a.DetectedMonthsJson));

    public MonthCoverageSummary ComputeCoverageFromJson(IEnumerable<string> detectedMonthsJsonItems)
    {
        var counts = OrderedMonths.ToDictionary(m => m, _ => 0);

        foreach (var json in detectedMonthsJsonItems)
        {
            List<string> months;
            try
            {
                months = JsonSerializer.Deserialize<List<string>>(json) ?? [];
            }
            catch
            {
                months = [];
            }

            foreach (var m in months.Distinct(StringComparer.Ordinal))
            {
                if (counts.ContainsKey(m))
                    counts[m]++;
            }
        }

        var strong = OrderedMonths.Where(m => counts[m] >= 2).ToList();
        var thin = OrderedMonths.Where(m => counts[m] == 1).ToList();
        var missing = OrderedMonths.Where(m => counts[m] == 0).ToList();

        return new MonthCoverageSummary(counts, strong, thin, missing);
    }

    private static void ExtractMonthsFromText(string text, HashSet<string> months, bool allowShortMonthNumber = false)
    {
        if (string.IsNullOrWhiteSpace(text)) return;

        foreach (Match match in IsoDateRegex().Matches(text))
        {
            var mm = match.Groups[2].Value;
            if (MonthLookup.TryGetValue(mm, out var abbr))
                months.Add(abbr);
        }

        foreach (Match match in MonthNameRegex().Matches(text))
        {
            var key = match.Groups[1].Value;
            if (MonthLookup.TryGetValue(key, out var abbr))
                months.Add(abbr);
        }

        foreach (Match match in QuarterRegex().Matches(text))
        {
            if (QuarterMonths.TryGetValue(match.Groups[1].Value, out var qMonths))
            {
                foreach (var qm in qMonths)
                    months.Add(qm);
            }
        }

        if (allowShortMonthNumber && MonthLookup.TryGetValue(text.Trim(), out var numMonth))
        {
            months.Add(numMonth);
        }
    }

    private static List<string> OrderMonths(HashSet<string> months)
        => OrderedMonths.Where(months.Contains).ToList();

    private static string? BuildDateRange(List<string> orderedMonths)
    {
        if (orderedMonths.Count == 0) return null;
        if (orderedMonths.Count == 1) return orderedMonths[0];
        return $"{orderedMonths.First()}–{orderedMonths.Last()} ({orderedMonths.Count} mo)";
    }

    private static int CountJsonEntries(JsonElement element)
    {
        return element.ValueKind switch
        {
            JsonValueKind.Array => element.GetArrayLength(),
            JsonValueKind.Object => element.EnumerateObject().Sum(p =>
                p.Value.ValueKind == JsonValueKind.Array ? p.Value.GetArrayLength() : 1),
            _ => 1
        };
    }
}
