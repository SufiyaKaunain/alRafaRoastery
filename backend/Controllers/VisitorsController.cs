using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using AlRafaApi.Data;
using AlRafaApi.Models;
using AlRafaApi.Services;

namespace AlRafaApi.Controllers;

public class VisitorTrackRequest
{
    public string? SessionId { get; set; }
    public string? PagePath { get; set; }
    public string? PageTitle { get; set; }
    public string? Referrer { get; set; }
    public string? Language { get; set; }
    public string? DeviceType { get; set; }
    public string? Browser { get; set; }
    public string? IpAddress { get; set; }
    public string? EventType { get; set; }
    public string? EventDetails { get; set; }
    public string? CustomerName { get; set; }
    public string? Notes { get; set; }
}

public class VisitorUpdateRequest
{
    public string? PagePath { get; set; }
    public string? PageTitle { get; set; }
    public string? Language { get; set; }
    public string? DeviceType { get; set; }
    public string? Browser { get; set; }
    public string? IpAddress { get; set; }
    public string? CustomerName { get; set; }
    public string? EventType { get; set; }
    public string? EventDetails { get; set; }
    public string? Notes { get; set; }
}

[ApiController]
[Route("api/[controller]")]
public class VisitorsController : ControllerBase
{
    private static readonly TimeSpan ActivityThrottleInterval = TimeSpan.FromMinutes(20);
    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;

    public VisitorsController(AppDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    // POST: api/visitors/track
    // Updates the existing session row & authenticated user's last_seen_at/last_active_at/last_browser
    // (throttled to at most once every 20 minutes per active session for page views).
    [HttpPost("track")]
    public async Task<IActionResult> TrackVisitor([FromBody] VisitorTrackRequest request)
    {
        var sessionId = string.IsNullOrWhiteSpace(request.SessionId)
            ? Guid.NewGuid().ToString("N")[..16]
            : request.SessionId.Trim();
        if (sessionId.Length > 100) sessionId = sessionId[..100];

        var pagePath = string.IsNullOrWhiteSpace(request.PagePath) ? "/" : request.PagePath.Trim();
        if (pagePath.Length > 300) pagePath = pagePath[..300];

        var eventType = string.IsNullOrWhiteSpace(request.EventType) ? "PageView" : request.EventType.Trim();
        var ua = Request.Headers["User-Agent"].ToString();
        var (parsedDevice, parsedBrowser) = ClientPrivacyHelper.ParseUserAgent(ua);
        var deviceType = !string.IsNullOrWhiteSpace(request.DeviceType) ? Truncate(request.DeviceType, 50)! : parsedDevice;
        var browser = !string.IsNullOrWhiteSpace(request.Browser) ? Truncate(request.Browser, 80)! : parsedBrowser;

        var forwardedFor = Request.Headers["X-Forwarded-For"].FirstOrDefault();
        var rawIp = !string.IsNullOrWhiteSpace(request.IpAddress)
            ? request.IpAddress.Trim()
            : (!string.IsNullOrWhiteSpace(forwardedFor)
                ? forwardedFor.Split(',')[0].Trim()
                : HttpContext.Connection.RemoteIpAddress?.ToString());
        var maskedIp = ClientPrivacyHelper.MaskIpAddress(rawIp);

        var now = DateTime.UtcNow;

        // 1. Update authenticated user's last_seen_at, last_active_at, and last_browser at most once every 20 min per active session
        var userUpdated = false;
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (int.TryParse(idStr, out var userId))
        {
            var user = await _context.Users.FindAsync(userId);
            if (user != null)
            {
                var sessionChanged = !string.Equals(user.LastSessionId, sessionId, StringComparison.Ordinal);
                var intervalElapsed = user.LastSeenAt == null || (now - user.LastSeenAt.Value) >= ActivityThrottleInterval;

                if (sessionChanged || intervalElapsed)
                {
                    user.LastSeenAt = now;
                    user.LastActiveAt = now;
                    user.LastBrowser = browser;
                    user.LastSessionId = sessionId;

                    var normalizedEmail = user.Email.Trim().ToLower();
                    var customer = await _context.Customers
                        .FirstOrDefaultAsync(c => c.Email != null && c.Email.ToLower() == normalizedEmail);
                    if (customer != null)
                    {
                        customer.LastActiveAt = now;
                        customer.LastBrowser = browser;
                        customer.UpdatedAt = now;
                    }

                    await _context.SaveChangesAsync();
                    userUpdated = true;
                }
            }
        }

        // 2. Update existing session record instead of inserting a new row on every visit
        var existing = await _context.WebsiteVisitors
            .OrderByDescending(v => v.UpdatedAt)
            .FirstOrDefaultAsync(v => v.SessionId == sessionId);

        if (existing != null)
        {
            var isPageView = eventType.Equals("PageView", StringComparison.OrdinalIgnoreCase);
            if (isPageView && (now - existing.UpdatedAt) < ActivityThrottleInterval)
            {
                return Ok(new { tracked = false, updated = false, userUpdated, reason = "throttled" });
            }

            existing.PagePath = pagePath;
            if (!string.IsNullOrWhiteSpace(request.PageTitle))
                existing.PageTitle = Truncate(request.PageTitle, 200);
            if (!string.IsNullOrWhiteSpace(request.Referrer))
                existing.Referrer = Truncate(request.Referrer, 500);
            existing.Language = string.IsNullOrWhiteSpace(request.Language) ? existing.Language : Truncate(request.Language, 10)!;
            existing.DeviceType = deviceType;
            existing.Browser = browser;
            existing.IpAddress = Truncate(maskedIp, 64);
            if (!string.IsNullOrWhiteSpace(request.CustomerName))
                existing.CustomerName = Truncate(request.CustomerName, 150);
            existing.EventType = Truncate(eventType, 60)!;
            if (!string.IsNullOrWhiteSpace(request.EventDetails))
                existing.EventDetails = Truncate(request.EventDetails, 500);
            if (!string.IsNullOrWhiteSpace(request.Notes))
                existing.Notes = Truncate(request.Notes, 500);
            existing.UpdatedAt = now;

            await _context.SaveChangesAsync();
            return Ok(new { tracked = true, updated = true, userUpdated, id = existing.Id, visitor = existing });
        }

        var visitor = new WebsiteVisitor
        {
            SessionId = sessionId,
            PagePath = pagePath,
            PageTitle = Truncate(request.PageTitle, 200),
            Referrer = Truncate(request.Referrer, 500),
            Language = string.IsNullOrWhiteSpace(request.Language) ? "en" : Truncate(request.Language, 10)!,
            DeviceType = deviceType,
            Browser = browser,
            UserAgent = Truncate(ua, 500),
            IpAddress = Truncate(maskedIp, 64),
            CustomerName = Truncate(request.CustomerName, 150),
            EventType = Truncate(eventType, 60)!,
            EventDetails = Truncate(request.EventDetails, 500),
            Notes = Truncate(request.Notes, 500),
            VisitedAt = now,
            UpdatedAt = now
        };

        _context.WebsiteVisitors.Add(visitor);
        await _context.SaveChangesAsync();

        return Ok(new { tracked = true, updated = false, userUpdated, id = visitor.Id, visitor });
    }

    // POST: api/visitors (Admin/API direct creation)
    [HttpPost]
    public async Task<ActionResult<WebsiteVisitor>> CreateVisitor([FromBody] VisitorTrackRequest request)
    {
        var ua = Request.Headers["User-Agent"].ToString();
        var (parsedDevice, parsedBrowser) = ClientPrivacyHelper.ParseUserAgent(ua);
        var now = DateTime.UtcNow;

        var visitor = new WebsiteVisitor
        {
            SessionId = string.IsNullOrWhiteSpace(request.SessionId)
                ? $"vis_{Guid.NewGuid():N}"[..16]
                : Truncate(request.SessionId, 100)!,
            PagePath = string.IsNullOrWhiteSpace(request.PagePath) ? "/" : Truncate(request.PagePath, 300)!,
            PageTitle = Truncate(request.PageTitle, 200),
            Referrer = Truncate(request.Referrer, 500),
            Language = string.IsNullOrWhiteSpace(request.Language) ? "en" : Truncate(request.Language, 10)!,
            DeviceType = !string.IsNullOrWhiteSpace(request.DeviceType) ? Truncate(request.DeviceType, 50)! : parsedDevice,
            Browser = !string.IsNullOrWhiteSpace(request.Browser) ? Truncate(request.Browser, 80)! : parsedBrowser,
            UserAgent = Truncate(ua, 500),
            IpAddress = Truncate(ClientPrivacyHelper.MaskIpAddress(request.IpAddress), 64),
            CustomerName = Truncate(request.CustomerName, 150),
            EventType = string.IsNullOrWhiteSpace(request.EventType) ? "PageView" : Truncate(request.EventType, 60)!,
            EventDetails = Truncate(request.EventDetails, 500),
            Notes = Truncate(request.Notes, 500),
            VisitedAt = now,
            UpdatedAt = now
        };

        _context.WebsiteVisitors.Add(visitor);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetVisitor), new { id = visitor.Id }, visitor);
    }

    // GET: api/visitors
    [HttpGet]
    public async Task<ActionResult<object>> GetVisitors(
        [FromQuery] string? search,
        [FromQuery] string? eventType,
        [FromQuery] string? deviceType,
        [FromQuery] int limit = 200)
    {
        var query = _context.WebsiteVisitors.AsQueryable();

        if (!string.IsNullOrWhiteSpace(eventType) && !eventType.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var et = eventType.Trim().ToLower();
            query = query.Where(v => v.EventType.ToLower() == et);
        }

        if (!string.IsNullOrWhiteSpace(deviceType) && !deviceType.Equals("ALL", StringComparison.OrdinalIgnoreCase))
        {
            var dt = deviceType.Trim().ToLower();
            query = query.Where(v => v.DeviceType.ToLower() == dt);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var s = search.Trim().ToLower();
            query = query.Where(v =>
                v.SessionId.ToLower().Contains(s) ||
                v.PagePath.ToLower().Contains(s) ||
                v.EventType.ToLower().Contains(s) ||
                (v.EventDetails != null && v.EventDetails.ToLower().Contains(s)) ||
                (v.CustomerName != null && v.CustomerName.ToLower().Contains(s)) ||
                (v.Notes != null && v.Notes.ToLower().Contains(s)) ||
                (v.IpAddress != null && v.IpAddress.ToLower().Contains(s)) ||
                v.Browser.ToLower().Contains(s));
        }

        var clampedLimit = Math.Clamp(limit, 1, 1000);
        var visitors = await query
            .OrderByDescending(v => v.UpdatedAt)
            .ThenByDescending(v => v.Id)
            .Take(clampedLimit)
            .ToListAsync();

        var todayUtc = DateTime.UtcNow.Date;
        var retentionDays = LogRetentionCleanupService.GetRetentionDays(_configuration);

        var totalVisits = await _context.WebsiteVisitors.CountAsync();
        var uniqueVisitors = await _context.WebsiteVisitors.Select(v => v.SessionId).Distinct().CountAsync();
        var todayVisits = await _context.WebsiteVisitors.CountAsync(v => v.UpdatedAt >= todayUtc);
        var pageViews = await _context.WebsiteVisitors.CountAsync(v => v.EventType == "PageView");
        var productViews = await _context.WebsiteVisitors.CountAsync(v => v.EventType == "ProductView");
        var whatsappOrders = await _context.WebsiteVisitors.CountAsync(v => v.EventType == "WhatsAppOrder");
        var mobileCount = await _context.WebsiteVisitors.CountAsync(v => v.DeviceType == "Mobile");
        var desktopCount = await _context.WebsiteVisitors.CountAsync(v => v.DeviceType == "Desktop");
        var tabletCount = await _context.WebsiteVisitors.CountAsync(v => v.DeviceType == "Tablet");

        var topPages = await _context.WebsiteVisitors
            .Where(v => v.EventType == "PageView")
            .GroupBy(v => v.PagePath)
            .Select(g => new { pagePath = g.Key, views = g.Count() })
            .OrderByDescending(x => x.views)
            .Take(6)
            .ToListAsync();

        return Ok(new
        {
            visitors,
            summary = new
            {
                totalVisits,
                uniqueVisitors,
                todayVisits,
                pageViews,
                productViews,
                whatsappOrders,
                mobileCount,
                desktopCount,
                tabletCount,
                retentionDays,
                topPages
            }
        });
    }

    // GET: api/visitors/5
    [HttpGet("{id}")]
    public async Task<ActionResult<WebsiteVisitor>> GetVisitor(int id)
    {
        var visitor = await _context.WebsiteVisitors.FindAsync(id);
        if (visitor == null)
            return NotFound(new { message = $"Visitor log #{id} not found." });

        return Ok(visitor);
    }

    // PUT: api/visitors/5
    [HttpPut("{id}")]
    public async Task<IActionResult> UpdateVisitor(int id, [FromBody] VisitorUpdateRequest request)
    {
        var existing = await _context.WebsiteVisitors.FindAsync(id);
        if (existing == null)
            return NotFound(new { message = $"Visitor log #{id} not found." });

        if (!string.IsNullOrWhiteSpace(request.PagePath))
            existing.PagePath = Truncate(request.PagePath, 300)!;

        if (request.PageTitle != null)
            existing.PageTitle = Truncate(request.PageTitle, 200);

        if (!string.IsNullOrWhiteSpace(request.Language))
            existing.Language = Truncate(request.Language, 10)!;

        if (!string.IsNullOrWhiteSpace(request.DeviceType))
            existing.DeviceType = Truncate(request.DeviceType, 50)!;

        if (!string.IsNullOrWhiteSpace(request.Browser))
            existing.Browser = Truncate(request.Browser, 80)!;

        if (request.IpAddress != null)
            existing.IpAddress = Truncate(ClientPrivacyHelper.MaskIpAddress(request.IpAddress), 64);

        if (request.CustomerName != null)
            existing.CustomerName = Truncate(request.CustomerName, 150);

        if (!string.IsNullOrWhiteSpace(request.EventType))
            existing.EventType = Truncate(request.EventType, 60)!;

        if (request.EventDetails != null)
            existing.EventDetails = Truncate(request.EventDetails, 500);

        if (request.Notes != null)
            existing.Notes = Truncate(request.Notes, 500);

        existing.UpdatedAt = DateTime.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(existing);
    }

    // PUT: api/visitors/session/{sessionId}
    [HttpPut("session/{sessionId}")]
    public async Task<IActionResult> UpdateVisitorSession(string sessionId, [FromBody] VisitorUpdateRequest request)
    {
        if (string.IsNullOrWhiteSpace(sessionId))
            return BadRequest(new { message = "SessionId is required." });

        var logs = await _context.WebsiteVisitors
            .Where(v => v.SessionId == sessionId.Trim())
            .ToListAsync();

        if (logs.Count == 0)
            return NotFound(new { message = $"No visitor records found for session '{sessionId}'." });

        var now = DateTime.UtcNow;
        foreach (var log in logs)
        {
            if (request.CustomerName != null) log.CustomerName = Truncate(request.CustomerName, 150);
            if (request.Notes != null) log.Notes = Truncate(request.Notes, 500);
            log.UpdatedAt = now;
        }

        await _context.SaveChangesAsync();
        return Ok(new { sessionId, updatedCount = logs.Count });
    }

    // DELETE: api/visitors/5
    [HttpDelete("{id}")]
    public async Task<IActionResult> DeleteVisitorLog(int id)
    {
        var log = await _context.WebsiteVisitors.FindAsync(id);
        if (log == null)
            return NotFound(new { message = $"Visitor log #{id} not found." });

        _context.WebsiteVisitors.Remove(log);
        await _context.SaveChangesAsync();
        return NoContent();
    }

    // DELETE: api/visitors/clear
    [HttpDelete("clear")]
    public async Task<IActionResult> ClearVisitorLogs()
    {
        var all = await _context.WebsiteVisitors.ToListAsync();
        _context.WebsiteVisitors.RemoveRange(all);
        await _context.SaveChangesAsync();
        return Ok(new { message = $"Cleared {all.Count} visitor log(s)." });
    }

    private static string? Truncate(string? value, int maxLen)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        return trimmed.Length > maxLen ? trimmed[..maxLen] : trimmed;
    }
}
