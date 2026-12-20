using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace AlRafaApi.Models;

[Table("WhatsAppOfferLogs")]
public class WhatsAppOfferLog
{
    [Key]
    public int Id { get; set; }

    [Required]
    [MaxLength(150)]
    public string OfferTitle { get; set; } = string.Empty;

    [Required]
    [MaxLength(2000)]
    public string MessageBody { get; set; } = string.Empty;

    [Required]
    [MaxLength(150)]
    public string RecipientName { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string RecipientPhone { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? RecipientEmail { get; set; }

    [MaxLength(60)]
    public string AudienceSegment { get; set; } = "Customer";

    [MaxLength(40)]
    public string DeliveryMode { get; set; } = "WhatsAppWeb";

    [MaxLength(40)]
    public string Status { get; set; } = "Opened";

    [MaxLength(500)]
    public string? ErrorDetails { get; set; }

    public int? CustomerId { get; set; }

    public int? UserId { get; set; }

    public DateTime SentAt { get; set; } = DateTime.UtcNow;
}
