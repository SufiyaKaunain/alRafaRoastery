using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using AlRafaApi.Data;
using AlRafaApi.Models;

namespace AlRafaApi.Controllers;

public class OfferRecipientDto
{
    public string Key { get; set; } = string.Empty;
    public int? CustomerId { get; set; }
    public int? UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? Phone { get; set; }
    public string? WhatsAppDigits { get; set; }
    public bool HasPhone { get; set; }
    public string? DeliveryAddress { get; set; }
    public string? Notes { get; set; }
    public string Segment { get; set; } = "Customer";
    public string Source { get; set; } = "Website";
    public string? AuthProvider { get; set; }
    public int TotalOrders { get; set; }
    public decimal TotalSpent { get; set; }
    public string? LastOrderedItems { get; set; }
    public DateTime? LastOrderAt { get; set; }
    public DateTime? LastActiveAt { get; set; }
    public string? LastBrowser { get; set; }
    public DateTime? CreatedAt { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public DateTime? LastOfferSentAt { get; set; }
    public string? LastOfferTitle { get; set; }
}

public class UpdateRecipientPhoneRequest
{
    public int? CustomerId { get; set; }
    public int? UserId { get; set; }
    public string? Email { get; set; }
    public string Phone { get; set; } = string.Empty;
}

public class OfferRecipientTarget
{
    public int? CustomerId { get; set; }
    public int? UserId { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string? Segment { get; set; }
}

public class LogManualOfferRequest
{
    public string OfferTitle { get; set; } = string.Empty;
    public string MessageBody { get; set; } = string.Empty;
    public OfferRecipientTarget Recipient { get; set; } = new();
}

public class CloudOfferBroadcastRequest
{
    public string OfferTitle { get; set; } = string.Empty;
    public string MessageTemplate { get; set; } = string.Empty;
    public List<OfferRecipientTarget> Recipients { get; set; } = new();
}

[ApiController]
[Route("api/whatsapp-offers")]
public class WhatsAppOffersController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;
    private readonly IHttpClientFactory _httpClientFactory;

    public WhatsAppOffersController(
        AppDbContext context,
        IConfiguration configuration,
        IHttpClientFactory httpClientFactory)
    {
        _context = context;
        _configuration = configuration;
        _httpClientFactory = httpClientFactory;
    }

    private bool IsCustomerRoleOnly() =>
        User.Identity?.IsAuthenticated == true && User.IsInRole("Customer");

    // GET: api/whatsapp-offers/audience
    [HttpGet("audience")]
    public async Task<ActionResult<object>> GetAudience()
    {
        if (IsCustomerRoleOnly()) return Forbid();
        var customers = await _context.Customers
            .OrderByDescending(c => c.UpdatedAt)
            .ThenByDescending(c => c.Id)
            .ToListAsync();

        var loggedInUsers = await _context.Users
            .Where(u => u.Role != "Admin")
            .OrderByDescending(u => u.LastActiveAt ?? u.LastSeenAt ?? u.CreatedAt)
            .ToListAsync();

        var recentLogs = await _context.WhatsAppOfferLogs
            .OrderByDescending(l => l.SentAt)
            .Take(500)
            .ToListAsync();

        var lastLogByEmail = new Dictionary<string, WhatsAppOfferLog>(StringComparer.OrdinalIgnoreCase);
        var lastLogByPhone = new Dictionary<string, WhatsAppOfferLog>(StringComparer.OrdinalIgnoreCase);
        foreach (var log in recentLogs)
        {
            if (!string.IsNullOrWhiteSpace(log.RecipientEmail) && !lastLogByEmail.ContainsKey(log.RecipientEmail))
            {
                lastLogByEmail[log.RecipientEmail] = log;
            }
            var digits = NormalizeWhatsAppDigits(log.RecipientPhone);
            if (!string.IsNullOrWhiteSpace(digits) && !lastLogByPhone.ContainsKey(digits))
            {
                lastLogByPhone[digits] = log;
            }
        }

        var merged = new List<OfferRecipientDto>();
        var byEmail = new Dictionary<string, OfferRecipientDto>(StringComparer.OrdinalIgnoreCase);
        var byPhone = new Dictionary<string, OfferRecipientDto>(StringComparer.OrdinalIgnoreCase);

        foreach (var c in customers)
        {
            var emailKey = c.Email?.Trim().ToLower();
            var digits = NormalizeWhatsAppDigits(c.Phone);

            OfferRecipientDto? existing = null;
            if (!string.IsNullOrWhiteSpace(emailKey) && byEmail.TryGetValue(emailKey, out var byE)) existing = byE;
            if (existing == null && !string.IsNullOrWhiteSpace(digits) && byPhone.TryGetValue(digits, out var byP)) existing = byP;

            if (existing != null)
            {
                existing.TotalOrders += c.TotalOrders;
                existing.TotalSpent += c.TotalSpent;
                if (string.IsNullOrWhiteSpace(existing.Phone) && !string.IsNullOrWhiteSpace(c.Phone))
                {
                    existing.Phone = c.Phone.Trim();
                    existing.WhatsAppDigits = digits;
                    existing.HasPhone = !string.IsNullOrWhiteSpace(digits);
                }
                if (string.IsNullOrWhiteSpace(existing.DeliveryAddress) && !string.IsNullOrWhiteSpace(c.DeliveryAddress))
                {
                    existing.DeliveryAddress = c.DeliveryAddress.Trim();
                }
                if (string.IsNullOrWhiteSpace(existing.Notes) && !string.IsNullOrWhiteSpace(c.Notes))
                {
                    existing.Notes = c.Notes.Trim();
                }
                if (string.IsNullOrWhiteSpace(existing.LastOrderedItems) && !string.IsNullOrWhiteSpace(c.LastOrderedItems))
                {
                    existing.LastOrderedItems = c.LastOrderedItems;
                }
                if (c.LastOrderAt.HasValue && (!existing.LastOrderAt.HasValue || c.LastOrderAt > existing.LastOrderAt))
                {
                    existing.LastOrderAt = c.LastOrderAt;
                }
                continue;
            }

            var dto = new OfferRecipientDto
            {
                Key = $"customer_{c.Id}",
                CustomerId = c.Id,
                FullName = c.FullName,
                Email = emailKey,
                Phone = string.IsNullOrWhiteSpace(c.Phone) ? null : c.Phone.Trim(),
                WhatsAppDigits = digits,
                HasPhone = !string.IsNullOrWhiteSpace(digits),
                DeliveryAddress = string.IsNullOrWhiteSpace(c.DeliveryAddress) ? null : c.DeliveryAddress.Trim(),
                Notes = string.IsNullOrWhiteSpace(c.Notes) ? null : c.Notes.Trim(),
                Segment = c.TotalOrders > 0 ? "Previous Customer" : "Customer Lead",
                Source = c.Source,
                TotalOrders = c.TotalOrders,
                TotalSpent = c.TotalSpent,
                LastOrderedItems = c.LastOrderedItems,
                LastOrderAt = c.LastOrderAt,
                LastActiveAt = c.LastActiveAt ?? c.LastOrderAt ?? c.UpdatedAt,
                LastBrowser = c.LastBrowser,
                CreatedAt = c.CreatedAt,
                UpdatedAt = c.UpdatedAt,
            };

            merged.Add(dto);
            if (!string.IsNullOrWhiteSpace(emailKey)) byEmail[emailKey] = dto;
            if (!string.IsNullOrWhiteSpace(digits)) byPhone[digits] = dto;
        }

        foreach (var u in loggedInUsers)
        {
            var emailKey = u.Email.Trim().ToLower();
            var digits = NormalizeWhatsAppDigits(u.Phone);

            OfferRecipientDto? existing = null;
            if (byEmail.TryGetValue(emailKey, out var byE)) existing = byE;
            if (existing == null && !string.IsNullOrWhiteSpace(digits) && byPhone.TryGetValue(digits, out var byP)) existing = byP;

            var userActivity = u.LastActiveAt ?? u.LastSeenAt ?? u.CreatedAt;

            if (existing != null)
            {
                existing.UserId = u.Id;
                existing.AuthProvider = u.AuthProvider;
                existing.Segment = existing.TotalOrders > 0 ? "Previous Customer & Registered User" : "Logged-In User";
                if (string.IsNullOrWhiteSpace(existing.Phone) && !string.IsNullOrWhiteSpace(u.Phone))
                {
                    existing.Phone = u.Phone.Trim();
                    existing.WhatsAppDigits = digits;
                    existing.HasPhone = !string.IsNullOrWhiteSpace(digits);
                }
                if (existing.LastActiveAt == null || userActivity > existing.LastActiveAt)
                {
                    existing.LastActiveAt = userActivity;
                }
                if (string.IsNullOrWhiteSpace(existing.LastBrowser) && !string.IsNullOrWhiteSpace(u.LastBrowser))
                {
                    existing.LastBrowser = u.LastBrowser;
                }
            }
            else
            {
                var dto = new OfferRecipientDto
                {
                    Key = $"user_{u.Id}",
                    UserId = u.Id,
                    FullName = u.FullName,
                    Email = emailKey,
                    Phone = string.IsNullOrWhiteSpace(u.Phone) ? null : u.Phone.Trim(),
                    WhatsAppDigits = digits,
                    HasPhone = !string.IsNullOrWhiteSpace(digits),
                    Segment = "Logged-In User",
                    Source = u.AuthProvider == "Google" ? "Google Sign-In" : "Website Signup",
                    AuthProvider = u.AuthProvider,
                    TotalOrders = 0,
                    TotalSpent = 0m,
                    LastActiveAt = userActivity,
                    LastBrowser = u.LastBrowser,
                    CreatedAt = u.CreatedAt,
                    UpdatedAt = userActivity,
                };
                merged.Add(dto);
                byEmail[emailKey] = dto;
                if (!string.IsNullOrWhiteSpace(digits)) byPhone[digits] = dto;
            }
        }

        foreach (var item in merged)
        {
            WhatsAppOfferLog? lastLog = null;
            if (!string.IsNullOrWhiteSpace(item.WhatsAppDigits) && lastLogByPhone.TryGetValue(item.WhatsAppDigits, out var lp))
            {
                lastLog = lp;
            }
            else if (!string.IsNullOrWhiteSpace(item.Email) && lastLogByEmail.TryGetValue(item.Email, out var le))
            {
                lastLog = le;
            }

            if (lastLog != null)
            {
                item.LastOfferSentAt = lastLog.SentAt;
                item.LastOfferTitle = lastLog.OfferTitle;
            }
        }

        var ordered = merged
            .OrderByDescending(r => r.HasPhone)
            .ThenByDescending(r => r.TotalOrders)
            .ThenByDescending(r => r.LastActiveAt)
            .ToList();

        var (cloudToken, cloudPhoneId) = GetWhatsAppCloudConfig();

        return Ok(new
        {
            audience = ordered,
            cloudApiConfigured = !string.IsNullOrWhiteSpace(cloudToken) && !string.IsNullOrWhiteSpace(cloudPhoneId),
            summary = new
            {
                totalAudience = ordered.Count,
                reachableCount = ordered.Count(r => r.HasPhone),
                missingPhoneCount = ordered.Count(r => !r.HasPhone),
                previousCustomersCount = ordered.Count(r => r.CustomerId.HasValue),
                loggedInUsersCount = ordered.Count(r => r.UserId.HasValue),
                repeatBuyersCount = ordered.Count(r => r.TotalOrders > 1),
            }
        });
    }

    // PUT: api/whatsapp-offers/recipient-phone
    [HttpPut("recipient-phone")]
    public async Task<ActionResult<object>> UpdateRecipientPhone([FromBody] UpdateRecipientPhoneRequest request)
    {
        if (IsCustomerRoleOnly()) return Forbid();
        var phone = (request.Phone ?? string.Empty).Trim();
        var digits = NormalizeWhatsAppDigits(phone);
        if (string.IsNullOrWhiteSpace(digits))
        {
            return BadRequest(new { message = "Please enter a valid WhatsApp phone number with country code (e.g. +971 50 123 4567)." });
        }

        var normalizedEmail = request.Email?.Trim().ToLower();
        var now = DateTime.UtcNow;

        if (request.CustomerId.HasValue)
        {
            var customer = await _context.Customers.FindAsync(request.CustomerId.Value);
            if (customer != null)
            {
                customer.Phone = Truncate(phone, 50);
                customer.UpdatedAt = now;
                if (string.IsNullOrWhiteSpace(normalizedEmail) && !string.IsNullOrWhiteSpace(customer.Email))
                {
                    normalizedEmail = customer.Email.Trim().ToLower();
                }
            }
        }

        if (request.UserId.HasValue)
        {
            var user = await _context.Users.FindAsync(request.UserId.Value);
            if (user != null)
            {
                user.Phone = Truncate(phone, 50);
                if (string.IsNullOrWhiteSpace(normalizedEmail))
                {
                    normalizedEmail = user.Email.Trim().ToLower();
                }
            }
        }

        if (!string.IsNullOrWhiteSpace(normalizedEmail))
        {
            var matchingCustomers = await _context.Customers
                .Where(c => c.Email != null && c.Email.ToLower() == normalizedEmail && string.IsNullOrWhiteSpace(c.Phone))
                .ToListAsync();
            foreach (var mc in matchingCustomers)
            {
                mc.Phone = Truncate(phone, 50);
                mc.UpdatedAt = now;
            }

            var matchingUser = await _context.Users.FirstOrDefaultAsync(u => u.Email == normalizedEmail);
            if (matchingUser != null && string.IsNullOrWhiteSpace(matchingUser.Phone))
            {
                matchingUser.Phone = Truncate(phone, 50);
            }
        }

        await _context.SaveChangesAsync();

        return Ok(new
        {
            phone = Truncate(phone, 50),
            whatsAppDigits = digits
        });
    }

    // POST: api/whatsapp-offers/log-manual
    [HttpPost("log-manual")]
    public async Task<ActionResult<WhatsAppOfferLog>> LogManualOffer([FromBody] LogManualOfferRequest request)
    {
        if (IsCustomerRoleOnly()) return Forbid();
        var digits = NormalizeWhatsAppDigits(request.Recipient?.Phone);
        if (string.IsNullOrWhiteSpace(digits))
        {
            return BadRequest(new { message = "A valid recipient phone number is required." });
        }

        var log = new WhatsAppOfferLog
        {
            OfferTitle = Truncate(string.IsNullOrWhiteSpace(request.OfferTitle) ? "Special Offer" : request.OfferTitle, 150)!,
            MessageBody = Truncate(request.MessageBody, 2000) ?? string.Empty,
            RecipientName = Truncate(string.IsNullOrWhiteSpace(request.Recipient?.FullName) ? "Customer" : request.Recipient.FullName, 150)!,
            RecipientPhone = digits,
            RecipientEmail = Truncate(request.Recipient?.Email, 200),
            AudienceSegment = Truncate(request.Recipient?.Segment ?? "Customer", 60)!,
            DeliveryMode = "WhatsAppWeb",
            Status = "OpenedInWhatsApp",
            CustomerId = request.Recipient?.CustomerId,
            UserId = request.Recipient?.UserId,
            SentAt = DateTime.UtcNow
        };

        _context.WhatsAppOfferLogs.Add(log);
        await _context.SaveChangesAsync();

        return Ok(log);
    }

    // POST: api/whatsapp-offers/send-cloud
    [HttpPost("send-cloud")]
    public async Task<ActionResult<object>> SendViaCloudApi([FromBody] CloudOfferBroadcastRequest request)
    {
        if (IsCustomerRoleOnly()) return Forbid();
        var (token, phoneNumberId) = GetWhatsAppCloudConfig();
        if (string.IsNullOrWhiteSpace(token) || string.IsNullOrWhiteSpace(phoneNumberId))
        {
            return StatusCode(503, new
            {
                message = "WhatsApp Cloud API is not configured. Add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in .env, or use the built-in WhatsApp Web Sender."
            });
        }

        if (string.IsNullOrWhiteSpace(request.MessageTemplate))
        {
            return BadRequest(new { message = "Offer message cannot be empty." });
        }

        if (request.Recipients == null || request.Recipients.Count == 0)
        {
            return BadRequest(new { message = "Select at least one recipient with a WhatsApp phone number." });
        }

        var title = Truncate(string.IsNullOrWhiteSpace(request.OfferTitle) ? "Special Offer" : request.OfferTitle, 150)!;
        var client = _httpClientFactory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var endpoint = $"https://graph.facebook.com/v21.0/{Uri.EscapeDataString(phoneNumberId)}/messages";
        var sentCount = 0;
        var failedCount = 0;
        var results = new List<object>();

        foreach (var recipient in request.Recipients)
        {
            var digits = NormalizeWhatsAppDigits(recipient.Phone);
            if (string.IsNullOrWhiteSpace(digits))
            {
                failedCount++;
                results.Add(new { name = recipient.FullName, phone = recipient.Phone, status = "Failed", error = "Invalid phone number" });
                continue;
            }

            var personalized = PersonalizeMessage(request.MessageTemplate, recipient.FullName);
            var payload = new
            {
                messaging_product = "whatsapp",
                recipient_type = "individual",
                to = digits,
                type = "text",
                text = new { preview_url = true, body = personalized }
            };

            string status = "Sent";
            string? errorDetails = null;
            try
            {
                var content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json");
                var res = await client.PostAsync(endpoint, content);
                if (!res.IsSuccessStatusCode)
                {
                    status = "Failed";
                    errorDetails = Truncate(await res.Content.ReadAsStringAsync(), 500);
                    failedCount++;
                }
                else
                {
                    sentCount++;
                }
            }
            catch (Exception ex)
            {
                status = "Failed";
                errorDetails = Truncate(ex.Message, 500);
                failedCount++;
            }

            var log = new WhatsAppOfferLog
            {
                OfferTitle = title,
                MessageBody = Truncate(personalized, 2000) ?? string.Empty,
                RecipientName = Truncate(string.IsNullOrWhiteSpace(recipient.FullName) ? "Customer" : recipient.FullName, 150)!,
                RecipientPhone = digits,
                RecipientEmail = Truncate(recipient.Email, 200),
                AudienceSegment = Truncate(recipient.Segment ?? "Customer", 60)!,
                DeliveryMode = "CloudAPI",
                Status = status,
                ErrorDetails = errorDetails,
                CustomerId = recipient.CustomerId,
                UserId = recipient.UserId,
                SentAt = DateTime.UtcNow
            };
            _context.WhatsAppOfferLogs.Add(log);

            results.Add(new { name = recipient.FullName, phone = digits, status, error = errorDetails });
        }

        await _context.SaveChangesAsync();

        return Ok(new
        {
            sentCount,
            failedCount,
            results
        });
    }

    // GET: api/whatsapp-offers/history
    [HttpGet("history")]
    public async Task<ActionResult<IEnumerable<WhatsAppOfferLog>>> GetHistory([FromQuery] int limit = 100)
    {
        if (IsCustomerRoleOnly()) return Forbid();
        var clamped = Math.Clamp(limit, 1, 500);
        var logs = await _context.WhatsAppOfferLogs
            .OrderByDescending(l => l.SentAt)
            .Take(clamped)
            .ToListAsync();
        return Ok(logs);
    }

    private (string? accessToken, string? phoneNumberId) GetWhatsAppCloudConfig()
    {
        var token = _configuration["WhatsApp:AccessToken"]
            ?? Environment.GetEnvironmentVariable("WHATSAPP_ACCESS_TOKEN");
        var phoneId = _configuration["WhatsApp:PhoneNumberId"]
            ?? Environment.GetEnvironmentVariable("WHATSAPP_PHONE_NUMBER_ID");

        token = token?.Trim();
        phoneId = phoneId?.Trim();
        if (string.IsNullOrWhiteSpace(token) || token.StartsWith("your_", StringComparison.OrdinalIgnoreCase))
            token = null;
        if (string.IsNullOrWhiteSpace(phoneId) || phoneId.StartsWith("your_", StringComparison.OrdinalIgnoreCase))
            phoneId = null;

        return (token, phoneId);
    }

    private static string PersonalizeMessage(string template, string? fullName)
    {
        var name = string.IsNullOrWhiteSpace(fullName) ? "Valued Customer" : fullName.Trim();
        var firstName = name.Split(' ', StringSplitOptions.RemoveEmptyEntries).FirstOrDefault() ?? name;
        return template
            .Replace("{name}", name, StringComparison.OrdinalIgnoreCase)
            .Replace("{firstName}", firstName, StringComparison.OrdinalIgnoreCase);
    }

    public static string? NormalizeWhatsAppDigits(string? rawPhone)
    {
        if (string.IsNullOrWhiteSpace(rawPhone)) return null;
        var digits = new string(rawPhone.Where(char.IsDigit).ToArray());
        if (digits.StartsWith("00"))
        {
            digits = digits[2..];
        }
        // Normalize UAE local mobile format 05XXXXXXXX -> 9715XXXXXXXX or 5XXXXXXXX -> 9715XXXXXXXX
        if (digits.Length == 10 && digits.StartsWith("05"))
        {
            digits = "971" + digits[1..];
        }
        else if (digits.Length == 9 && digits.StartsWith("5"))
        {
            digits = "971" + digits;
        }
        if (digits.Length < 7 || digits.Length > 15) return null;
        return digits;
    }

    private static string? Truncate(string? value, int maxLen)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        return trimmed.Length > maxLen ? trimmed[..maxLen] : trimmed;
    }
}
