using System.ComponentModel.DataAnnotations;

namespace YearInReview.Api.Models;

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();

    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required, MaxLength(120)]
    public string Name { get; set; } = string.Empty;

    [Required]
    public string PasswordHash { get; set; } = string.Empty;

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<ArtifactItem> Artifacts { get; set; } = new List<ArtifactItem>();
    public ICollection<AnalysisSnapshot> Analyses { get; set; } = new List<AnalysisSnapshot>();
}

public class ArtifactItem
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public User? User { get; set; }

    [Required, MaxLength(200)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(40)]
    public string SourceType { get; set; } = "journal"; // journal, calendar, csv, project_log, retro

    [Required, MaxLength(16)]
    public string FileFormat { get; set; } = "txt"; // txt, csv, json

    public string RawContent { get; set; } = string.Empty;
    public string ParsedSummary { get; set; } = string.Empty;
    public string? DateRange { get; set; }
    public string DetectedMonthsJson { get; set; } = "[]";
    public int EntryCount { get; set; }
    public bool IsPrivate { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}

public class AnalysisSnapshot
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public User? User { get; set; }

    public string AnalysisJson { get; set; } = "{}";
    public string? PlanJson { get; set; }
    public string? StoryMarkdown { get; set; }
    public int StoryExcludedPrivateCount { get; set; }
    public int StoryIncludedPublicCount { get; set; }
    public string? ShareToken { get; set; }
    public bool ShareEnabled { get; set; }
    public bool AnalysisIsStale { get; set; }
    public bool PlanIsStale { get; set; }
    public bool StoryIsStale { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public ICollection<ConversationMessage> Messages { get; set; } = new List<ConversationMessage>();
}

public class ConversationMessage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid AnalysisSnapshotId { get; set; }
    public AnalysisSnapshot? AnalysisSnapshot { get; set; }

    [Required, MaxLength(20)]
    public string Role { get; set; } = "user"; // user | assistant

    public string Content { get; set; } = string.Empty;
    public string CitationsJson { get; set; } = "[]";
    public bool Reshaped { get; set; }
    public string? TargetInsightId { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
