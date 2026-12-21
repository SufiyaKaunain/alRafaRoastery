using System.Security.Cryptography;

namespace AlRafaApi.Config;

public sealed class JwtSettings
{
    public string Key { get; init; } = string.Empty;
    public string Issuer { get; init; } = "AlRafaApi";
    public string Audience { get; init; } = "AlRafaFrontend";
    public double ExpireHours { get; init; } = 24;
    public bool IsEphemeralKey { get; init; }

    public static JwtSettings Resolve(IConfiguration configuration)
    {
        var section = configuration.GetSection("Jwt");

        var key = FirstNonEmpty(
            section["Key"],
            Environment.GetEnvironmentVariable("Jwt__Key"),
            Environment.GetEnvironmentVariable("JWT_KEY"),
            Environment.GetEnvironmentVariable("JWT_SECRET"),
            Environment.GetEnvironmentVariable("Jwt_Key"));

        var isEphemeral = false;
        if (string.IsNullOrWhiteSpace(key) || key.Length < 16)
        {
            isEphemeral = true;
            key = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
        }

        var issuer = FirstNonEmpty(
            section["Issuer"],
            Environment.GetEnvironmentVariable("Jwt__Issuer"),
            Environment.GetEnvironmentVariable("JWT_ISSUER")) ?? "AlRafaApi";

        var audience = FirstNonEmpty(
            section["Audience"],
            Environment.GetEnvironmentVariable("Jwt__Audience"),
            Environment.GetEnvironmentVariable("JWT_AUDIENCE")) ?? "AlRafaFrontend";

        var expireRaw = FirstNonEmpty(
            section["ExpireHours"],
            Environment.GetEnvironmentVariable("Jwt__ExpireHours"),
            Environment.GetEnvironmentVariable("JWT_EXPIRE_HOURS"));

        var expireHours = double.TryParse(expireRaw, out var hrs) && hrs > 0 ? hrs : 24;

        return new JwtSettings
        {
            Key = key,
            Issuer = issuer,
            Audience = audience,
            ExpireHours = expireHours,
            IsEphemeralKey = isEphemeral
        };
    }

    public static string? ResolveConnectionString(IConfiguration configuration)
    {
        var conn = configuration.GetConnectionString("DefaultConnection");
        if (!string.IsNullOrWhiteSpace(conn))
        {
            return ConvertPostgresUrlIfNeeded(conn.Trim());
        }

        var databaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
        if (!string.IsNullOrWhiteSpace(databaseUrl))
        {
            return ConvertPostgresUrlIfNeeded(databaseUrl.Trim());
        }

        return null;
    }

    private static string ConvertPostgresUrlIfNeeded(string value)
    {
        if (!value.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) &&
            !value.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            return value;
        }

        if (!Uri.TryCreate(value, UriKind.Absolute, out var uri))
        {
            return value;
        }

        var userInfo = uri.UserInfo.Split(':', 2);
        var username = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : string.Empty;
        var password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty;
        var database = uri.AbsolutePath.TrimStart('/');
        var port = uri.Port > 0 ? uri.Port : 5432;

        return $"Host={uri.Host};Port={port};Database={database};Username={username};Password={password};SSL Mode=Require;Trust Server Certificate=true";
    }

    private static string? FirstNonEmpty(params string?[] values)
    {
        foreach (var v in values)
        {
            if (!string.IsNullOrWhiteSpace(v))
                return v.Trim();
        }
        return null;
    }
}
