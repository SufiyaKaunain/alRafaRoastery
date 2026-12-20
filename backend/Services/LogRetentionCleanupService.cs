using Microsoft.EntityFrameworkCore;
using AlRafaApi.Data;

namespace AlRafaApi.Services;

/// <summary>
/// Periodically deletes WebsiteVisitors logs older than the configured retention window (30-90 days, default 60).
/// </summary>
public class LogRetentionCleanupService : BackgroundService
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IConfiguration _configuration;
    private readonly ILogger<LogRetentionCleanupService> _logger;

    public LogRetentionCleanupService(
        IServiceScopeFactory scopeFactory,
        IConfiguration configuration,
        ILogger<LogRetentionCleanupService> logger)
    {
        _scopeFactory = scopeFactory;
        _configuration = configuration;
        _logger = logger;
    }

    public static int GetRetentionDays(IConfiguration configuration)
    {
        var raw = Environment.GetEnvironmentVariable("VISITOR_LOG_RETENTION_DAYS")
            ?? configuration["Analytics:RetentionDays"];

        if (int.TryParse(raw, out var days))
        {
            return Math.Clamp(days, 30, 90);
        }

        return 60;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Initial short delay so startup migrations complete cleanly
        await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await PurgeExpiredLogsAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Visitor log retention cleanup encountered an error.");
            }

            await Task.Delay(TimeSpan.FromHours(12), stoppingToken);
        }
    }

    public async Task<int> PurgeExpiredLogsAsync(CancellationToken cancellationToken = default)
    {
        var retentionDays = GetRetentionDays(_configuration);
        var cutoff = DateTime.UtcNow.AddDays(-retentionDays);

        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var deleted = await db.WebsiteVisitors
            .Where(v => v.UpdatedAt < cutoff && v.VisitedAt < cutoff)
            .ExecuteDeleteAsync(cancellationToken);

        if (deleted > 0)
        {
            _logger.LogInformation("Purged {Count} visitor log(s) older than {Days} days.", deleted, retentionDays);
        }

        return deleted;
    }
}
