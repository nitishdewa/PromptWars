using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using YearInReview.Api.Models;

namespace YearInReview.Api.Services;

public static partial class AnalysisJsonService
{
    public static readonly string[] AllowedSections = ["patterns", "turningPoints", "blindSpots"];
    private static readonly string[] OrderedMonths =
        ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    private static readonly string[] AllowedConfidence = ["high", "medium", "thin"];
    private static readonly string[] AllowedEvidenceLevels = ["strong", "medium", "thin", "missing"];

    [GeneratedRegex(@"^[A-Za-z0-9_-]{24,64}$")]
    private static partial Regex ShareTokenRegex();

    public static bool IsValidShareToken(string? token)
        => !string.IsNullOrWhiteSpace(token) && ShareTokenRegex().IsMatch(token);

    public static bool IsAllowedSection(string? section)
        => !string.IsNullOrWhiteSpace(section) &&
           AllowedSections.Contains(section, StringComparer.Ordinal);

    public static JsonObject? TryParseObject(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try
        {
            return JsonNode.Parse(json) as JsonObject;
        }
        catch
        {
            return null;
        }
    }

    public static JsonNode? TryParseNode(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try
        {
            return JsonNode.Parse(json);
        }
        catch
        {
            return null;
        }
    }

    public static string? GetStringOrNull(JsonObject? obj, string property)
    {
        if (obj == null || !obj.TryGetPropertyValue(property, out var node) || node == null)
            return null;

        if (node is JsonValue val && val.TryGetValue<string>(out var str))
            return str;

        return node.ToString();
    }

    public static bool GetBool(JsonObject? obj, string property, bool defaultValue = false)
    {
        if (obj == null || !obj.TryGetPropertyValue(property, out var node) || node == null)
            return defaultValue;

        if (node is JsonValue val)
        {
            if (val.TryGetValue<bool>(out var b)) return b;
            if (val.TryGetValue<string>(out var s) && bool.TryParse(s, out var parsed)) return parsed;
        }

        return defaultValue;
    }

    private static int ClampScore(JsonNode? node)
    {
        if (node is JsonValue val)
        {
            if (val.TryGetValue<int>(out var i)) return Math.Clamp(i, 0, 100);
            if (val.TryGetValue<double>(out var d)) return (int)Math.Clamp(Math.Round(d), 0, 100);
            if (val.TryGetValue<string>(out var s) && double.TryParse(s, out var p))
                return (int)Math.Clamp(Math.Round(p), 0, 100);
        }
        return 0;
    }

    /// <summary>
    /// Validates and normalizes Gemini's analysis JSON against server-detected month coverage.
    /// Ensures missing months always have zero scores and explicit "missing" status,
    /// prevents duplicate/missing insight IDs, and guarantees valid confidence values.
    /// </summary>
    public static string NormalizeAnalysisJson(string rawJson, MonthCoverageSummary coverage)
    {
        var root = TryParseObject(rawJson)
            ?? throw new GeminiUpstreamException("Gemini analysis response must be a JSON object.");

        if (string.IsNullOrWhiteSpace(GetStringOrNull(root, "summary")))
            root["summary"] = "Insufficient structured summary returned. Review the individual evidence cards below.";

        var dataCoverage = root["dataCoverage"] as JsonObject ?? new JsonObject();
        dataCoverage["strongMonths"] = new JsonArray(coverage.StrongMonths.Select(m => JsonValue.Create(m)).ToArray());
        dataCoverage["thinMonths"] = new JsonArray(coverage.ThinMonths.Select(m => JsonValue.Create(m)).ToArray());
        dataCoverage["missingMonths"] = new JsonArray(coverage.MissingMonths.Select(m => JsonValue.Create(m)).ToArray());

        var existingAdmission = GetStringOrNull(dataCoverage, "admission");
        if (string.IsNullOrWhiteSpace(existingAdmission))
        {
            var parts = new List<string>();
            if (coverage.MissingMonths.Count > 0)
                parts.Add($"No artifacts detected for: {string.Join(", ", coverage.MissingMonths)}.");
            if (coverage.ThinMonths.Count > 0)
                parts.Add($"Only one artifact covers: {string.Join(", ", coverage.ThinMonths)}.");
            dataCoverage["admission"] = parts.Count > 0
                ? string.Join(" ", parts)
                : "All 12 months have at least two artifacts detected.";
        }
        root["dataCoverage"] = dataCoverage;

        // Normalize monthlyPulse strictly for all 12 months.
        var byMonth = new Dictionary<string, JsonObject>(StringComparer.OrdinalIgnoreCase);
        if (root["monthlyPulse"] is JsonArray pulseArr)
        {
            foreach (var item in pulseArr)
            {
                if (item is not JsonObject mo) continue;
                var m = GetStringOrNull(mo, "month")?.Trim();
                if (!string.IsNullOrWhiteSpace(m) && m.Length >= 3)
                {
                    var key = m[..3];
                    byMonth.TryAdd(key, mo);
                }
            }
        }

        var normalizedPulse = new JsonArray();
        foreach (var month in OrderedMonths)
        {
            var count = coverage.MonthCounts.GetValueOrDefault(month, 0);
            if (count == 0)
            {
                normalizedPulse.Add(new JsonObject
                {
                    ["month"] = month,
                    ["energy"] = 0,
                    ["drain"] = 0,
                    ["output"] = 0,
                    ["evidenceLevel"] = "missing",
                    ["note"] = "No artifacts covering this month."
                });
                continue;
            }

            byMonth.TryGetValue(month, out var src);
            var level = GetStringOrNull(src, "evidenceLevel")?.Trim().ToLowerInvariant();
            if (count == 1)
            {
                level = "thin";
            }
            else if (level == null || !AllowedEvidenceLevels.Contains(level) || level == "missing")
            {
                level = "strong";
            }

            normalizedPulse.Add(new JsonObject
            {
                ["month"] = month,
                ["energy"] = ClampScore(src?["energy"]),
                ["drain"] = ClampScore(src?["drain"]),
                ["output"] = ClampScore(src?["output"]),
                ["evidenceLevel"] = level,
                ["note"] = GetStringOrNull(src, "note")?.Trim() is { Length: > 0 } n
                    ? n
                    : (count == 1 ? "Based on a single artifact; interpret cautiously." : string.Empty)
            });
        }
        root["monthlyPulse"] = normalizedPulse;

        NormalizeSection(root, "patterns", "p", isTurningPoint: false);
        NormalizeSection(root, "turningPoints", "t", isTurningPoint: true);
        NormalizeSection(root, "blindSpots", "b", isTurningPoint: false);

        return root.ToJsonString();
    }

    private static void NormalizeSection(JsonObject root, string section, string idPrefix, bool isTurningPoint)
    {
        var seenIds = new HashSet<string>(StringComparer.Ordinal);
        var normalized = new JsonArray();

        if (root[section] is JsonArray arr)
        {
            int index = 1;
            foreach (var node in arr)
            {
                if (node is not JsonObject obj) continue;

                var id = GetStringOrNull(obj, "id")?.Trim();
                if (string.IsNullOrWhiteSpace(id) || !seenIds.Add(id))
                {
                    id = $"{idPrefix}{index}";
                    while (!seenIds.Add(id))
                        id = $"{idPrefix}{++index}";
                }

                var confidence = GetStringOrNull(obj, "confidence")?.Trim().ToLowerInvariant();
                if (confidence == null || !AllowedConfidence.Contains(confidence))
                    confidence = "medium";

                var clean = new JsonObject
                {
                    ["id"] = id,
                    ["title"] = GetStringOrNull(obj, "title")?.Trim() ?? "Untitled insight",
                    ["description"] = GetStringOrNull(obj, "description")?.Trim() ?? string.Empty,
                    ["confidence"] = confidence,
                    ["thinEvidenceNote"] = GetStringOrNull(obj, "thinEvidenceNote")?.Trim() ?? string.Empty,
                    ["evidence"] = NormalizeEvidenceArray(obj["evidence"])
                };

                if (isTurningPoint)
                    clean["date"] = GetStringOrNull(obj, "date")?.Trim() ?? "Unspecified";

                var reshapedNote = GetStringOrNull(obj, "userReshapedNote")?.Trim();
                if (!string.IsNullOrWhiteSpace(reshapedNote))
                    clean["userReshapedNote"] = reshapedNote;

                normalized.Add(clean);
                index++;
            }
        }

        root[section] = normalized;
    }

    private static JsonArray NormalizeEvidenceArray(JsonNode? node)
    {
        var result = new JsonArray();
        if (node is not JsonArray arr) return result;

        foreach (var item in arr)
        {
            if (item is not JsonObject obj) continue;
            var source = GetStringOrNull(obj, "source")?.Trim();
            var excerpt = GetStringOrNull(obj, "excerpt")?.Trim();
            if (string.IsNullOrWhiteSpace(source) && string.IsNullOrWhiteSpace(excerpt))
                continue;

            result.Add(new JsonObject
            {
                ["source"] = source ?? "Unspecified source",
                ["date"] = GetStringOrNull(obj, "date")?.Trim() ?? string.Empty,
                ["excerpt"] = excerpt ?? string.Empty
            });
        }
        return result;
    }

    public static string NormalizePlanJson(string rawJson)
    {
        var root = TryParseObject(rawJson)
            ?? throw new GeminiUpstreamException("Gemini plan response must be a JSON object.");

        if (string.IsNullOrWhiteSpace(GetStringOrNull(root, "theme")))
            root["theme"] = "Grounded Year Ahead";

        if (root["quarters"] is not JsonArray)
            root["quarters"] = new JsonArray();
        if (root["stopDoing"] is not JsonArray)
            root["stopDoing"] = new JsonArray();
        if (root["earlyWarningSignals"] is not JsonArray)
            root["earlyWarningSignals"] = new JsonArray();

        return root.ToJsonString();
    }

    public static bool ApplyReshapeToSnapshot(
        AnalysisSnapshot snapshot,
        string? updatedSummary,
        JsonObject? updatedInsight,
        string fallbackNote)
    {
        var root = TryParseObject(snapshot.AnalysisJson);
        if (root == null) return false;

        var changed = false;

        if (!string.IsNullOrWhiteSpace(updatedSummary))
        {
            root["summary"] = updatedSummary.Trim();
            changed = true;
        }

        if (updatedInsight != null)
        {
            var section = GetStringOrNull(updatedInsight, "section")?.Trim();
            var id = GetStringOrNull(updatedInsight, "id")?.Trim();
            if (IsAllowedSection(section) &&
                !string.IsNullOrWhiteSpace(id) &&
                root[section!] is JsonArray arr)
            {
                var target = arr.FirstOrDefault(item =>
                    GetStringOrNull(item as JsonObject, "id") == id) as JsonObject;

                if (target != null)
                {
                    var title = GetStringOrNull(updatedInsight, "title");
                    if (!string.IsNullOrWhiteSpace(title)) target["title"] = title.Trim();

                    var description = GetStringOrNull(updatedInsight, "description");
                    if (!string.IsNullOrWhiteSpace(description)) target["description"] = description.Trim();

                    var confidence = GetStringOrNull(updatedInsight, "confidence")?.Trim().ToLowerInvariant();
                    if (confidence != null && AllowedConfidence.Contains(confidence))
                        target["confidence"] = confidence;

                    if (updatedInsight.TryGetPropertyValue("thinEvidenceNote", out var noteNode) && noteNode != null)
                        target["thinEvidenceNote"] = GetStringOrNull(updatedInsight, "thinEvidenceNote")?.Trim() ?? string.Empty;

                    var reshapedNote = GetStringOrNull(updatedInsight, "userReshapedNote");
                    target["userReshapedNote"] = !string.IsNullOrWhiteSpace(reshapedNote)
                        ? reshapedNote.Trim()
                        : fallbackNote.Trim();
                    target["reshapedAt"] = DateTime.UtcNow.ToString("O");
                    changed = true;
                }
            }
        }

        if (changed)
        {
            snapshot.AnalysisJson = root.ToJsonString();
            snapshot.PlanIsStale = true;
            snapshot.StoryIsStale = true;
        }

        return changed;
    }

    public static string RedactPrivateReferences(string markdown, IEnumerable<string> privateTitles)
    {
        if (string.IsNullOrEmpty(markdown)) return markdown;
        var result = markdown;

        foreach (var rawTitle in privateTitles.Distinct(StringComparer.OrdinalIgnoreCase).OrderByDescending(t => t.Length))
        {
            var title = rawTitle?.Trim();
            if (string.IsNullOrWhiteSpace(title)) continue;

            result = result.Replace(title, "[private item omitted]", StringComparison.OrdinalIgnoreCase);

            var withoutExt = Path.GetFileNameWithoutExtension(title);
            if (!string.IsNullOrWhiteSpace(withoutExt) && withoutExt.Length >= 8)
            {
                result = result.Replace(withoutExt, "[private item omitted]", StringComparison.OrdinalIgnoreCase);
            }
        }

        return result;
    }
}
