using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlRafaApi.Models;

[Table("WebsiteVisitors")]
public class WebsiteVisitor
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(100)]
    public string SessionId { get; set; } = string.Empty;

    [Required]
    [MaxLength(300)]
    public string PagePath { get; set; } = "/";

    [MaxLength(200)]
    public string? PageTitle { get; set; }

    [MaxLength(500)]
    public string? Referrer { get; set; }

    [MaxLength(10)]
    public string Language { get; set; } = "en";

    [MaxLength(50)]
    public string DeviceType { get; set; } = "Desktop";

    [MaxLength(80)]
    public string Browser { get; set; } = "Unknown";

    [MaxLength(500)]
    public string? UserAgent { get; set; }

    [MaxLength(64)]
    public string? IpAddress { get; set; }

    [MaxLength(150)]
    public string? CustomerName { get; set; }

    [MaxLength(60)]
    public string EventType { get; set; } = "PageView";

    [MaxLength(500)]
    public string? EventDetails { get; set; }

    [MaxLength(500)]
    public string? Notes { get; set; }

    public DateTime VisitedAt { get; set; } = DateTime.UtcNow;

    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
}
