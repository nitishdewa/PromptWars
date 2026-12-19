using Microsoft.EntityFrameworkCore;
using YearInReview.Api.Models;

namespace YearInReview.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<ArtifactItem> Artifacts => Set<ArtifactItem>();
    public DbSet<AnalysisSnapshot> Analyses => Set<AnalysisSnapshot>();
    public DbSet<ConversationMessage> Messages => Set<ConversationMessage>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>()
            .HasIndex(u => u.Email)
            .IsUnique();

        modelBuilder.Entity<ArtifactItem>()
            .HasIndex(a => new { a.UserId, a.CreatedAt });

        modelBuilder.Entity<ArtifactItem>()
            .HasOne(a => a.User)
            .WithMany(u => u.Artifacts)
            .HasForeignKey(a => a.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<AnalysisSnapshot>()
            .HasIndex(a => new { a.UserId, a.UpdatedAt });

        modelBuilder.Entity<AnalysisSnapshot>()
            .HasOne(a => a.User)
            .WithMany(u => u.Analyses)
            .HasForeignKey(a => a.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<AnalysisSnapshot>()
            .HasIndex(a => a.ShareToken)
            .IsUnique()
            .HasFilter("\"ShareToken\" IS NOT NULL");

        modelBuilder.Entity<ConversationMessage>()
            .HasIndex(m => new { m.AnalysisSnapshotId, m.CreatedAt });

        modelBuilder.Entity<ConversationMessage>()
            .HasOne(m => m.AnalysisSnapshot)
            .WithMany(s => s.Messages)
            .HasForeignKey(m => m.AnalysisSnapshotId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
