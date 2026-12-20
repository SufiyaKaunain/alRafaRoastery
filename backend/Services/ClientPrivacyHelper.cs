using System.Net;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;

namespace AlRafaApi.Services;

public static class ClientPrivacyHelper
{
    /// <summary>
    /// Masks IP addresses so raw client IPs are never persisted.
    /// IPv4 keeps the first 3 octets (e.g. 192.168.1.xxx); IPv6 masks the host portion.
    /// </summary>
    public static string? MaskIpAddress(string? rawIp)
    {
        if (string.IsNullOrWhiteSpace(rawIp)) return null;

        var trimmed = rawIp.Trim();
        if (trimmed.Contains(".xxx", StringComparison.OrdinalIgnoreCase) ||
            trimmed.EndsWith(":xxxx", StringComparison.OrdinalIgnoreCase))
        {
            return trimmed.Length > 64 ? trimmed[..64] : trimmed;
        }

        if (IPAddress.TryParse(trimmed, out var ip))
        {
            if (ip.IsIPv4MappedToIPv6)
            {
                ip = ip.MapToIPv4();
            }

            if (ip.AddressFamily == AddressFamily.InterNetwork)
            {
                var bytes = ip.GetAddressBytes();
                return $"{bytes[0]}.{bytes[1]}.{bytes[2]}.xxx";
            }

            if (ip.AddressFamily == AddressFamily.InterNetworkV6)
            {
                if (IPAddress.IsLoopback(ip))
                {
                    return "::xxxx";
                }

                var bytes = ip.GetAddressBytes();
                var prefix = $"{bytes[0]:x2}{bytes[1]:x2}:{bytes[2]:x2}{bytes[3]:x2}:{bytes[4]:x2}{bytes[5]:x2}";
                return $"{prefix}::xxxx";
            }
        }

        // Fallback: one-way SHA-256 prefix if input is non-standard
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(trimmed));
        return $"ip_{Convert.ToHexString(hashBytes)[..16].ToLowerInvariant()}";
    }

    /// <summary>
    /// Extracts normalized (deviceType, browser) from a User-Agent header.
    /// </summary>
    public static (string deviceType, string browser) ParseUserAgent(string? ua)
    {
        if (string.IsNullOrWhiteSpace(ua))
            return ("Unknown", "Unknown");

        var lower = ua.ToLowerInvariant();

        string device = "Desktop";
        if (lower.Contains("ipad") || lower.Contains("tablet"))
            device = "Tablet";
        else if (lower.Contains("mobile") || lower.Contains("android") || lower.Contains("iphone"))
            device = "Mobile";

        string browser = "Other";
        if (lower.Contains("edg/") || lower.Contains("edge/"))
            browser = "Edge";
        else if (lower.Contains("opr/") || lower.Contains("opera"))
            browser = "Opera";
        else if (lower.Contains("chrome/") && !lower.Contains("edg/"))
            browser = "Chrome";
        else if (lower.Contains("firefox/"))
            browser = "Firefox";
        else if (lower.Contains("safari/") && !lower.Contains("chrome/"))
            browser = "Safari";
        else if (lower.Contains("curl/"))
            browser = "curl";

        return (device, browser);
    }
}
