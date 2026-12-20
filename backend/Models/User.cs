using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlRafaApi.Models;

public class User
{
    public int Id { get; set; }

    [Required]
    [MaxLength(100)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [MaxLength(200)]
    public string Email { get; set; } = string.Empty;

    public string PasswordHash { get; set; } = string.Empty;

    [Required]
    [MaxLength(30)]
    public string Role { get; set; } = "Admin";

    [Required]
    [MaxLength(30)]
    public string AuthProvider { get; set; } = "Local";

    [MaxLength(128)]
    public string? GoogleSubjectId { get; set; }

    [MaxLength(500)]
    public string? AvatarUrl { get; set; }

    [MaxLength(50)]
    public string? Phone { get; set; }

    [Column("last_seen_at")]
    public DateTime? LastSeenAt { get; set; }

    [Column("last_active_at")]
    public DateTime? LastActiveAt { get; set; }

    [Column("last_browser")]
    [MaxLength(80)]
    public string? LastBrowser { get; set; }

    [Column("last_session_id")]
    [MaxLength(100)]
    public string? LastSessionId { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
