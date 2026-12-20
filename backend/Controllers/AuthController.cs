using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using AlRafaApi.Data;
using AlRafaApi.Models;
using AlRafaApi.Services;

namespace AlRafaApi.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;
    private readonly IHttpClientFactory _httpClientFactory;

    public AuthController(
        AppDbContext context,
        IConfiguration configuration,
        IHttpClientFactory httpClientFactory)
    {
        _context = context;
        _configuration = configuration;
        _httpClientFactory = httpClientFactory;
    }

    // POST: api/auth/signup (Admin portal signup)
    [HttpPost("signup")]
    public async Task<ActionResult<AuthResponse>> Signup(SignupRequest request)
    {
        var email = request.Email.Trim().ToLower();
        if (await _context.Users.AnyAsync(u => u.Email == email))
        {
            return Conflict(new { message = "An account with this email already exists." });
        }

        var now = DateTime.UtcNow;
        var (_, browser) = ClientPrivacyHelper.ParseUserAgent(Request.Headers["User-Agent"].ToString());
        var sessionId = Request.Headers["X-Session-Id"].FirstOrDefault()?.Trim();

        var user = new User
        {
            FullName = request.FullName.Trim(),
            Email = email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            Role = "Admin",
            AuthProvider = "Local",
            LastSeenAt = now,
            LastActiveAt = now,
            LastBrowser = browser,
            LastSessionId = Truncate(sessionId, 100),
            CreatedAt = now
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        return Ok(BuildAuthResponse(user));
    }

    // POST: api/auth/login (Admin portal login)
    [HttpPost("login")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
    {
        var email = request.Email.Trim().ToLower();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == email);

        if (user == null)
        {
            return Unauthorized(new { message = "Invalid email or password." });
        }

        if (string.Equals(user.Role, "Customer", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { message = "Customer accounts cannot sign in to the Admin Portal." });
        }

        if (string.IsNullOrWhiteSpace(user.PasswordHash) ||
            !BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Invalid email or password." });
        }

        await StampUserActivityAsync(user, force: true);

        return Ok(BuildAuthResponse(user));
    }

    // POST: api/auth/customer/signup (Storefront customer signup)
    [HttpPost("customer/signup")]
    public async Task<ActionResult<AuthResponse>> CustomerSignup([FromBody] SignupRequest request)
    {
        var email = request.Email.Trim().ToLower();
        var fullName = request.FullName.Trim();

        if (string.IsNullOrWhiteSpace(fullName))
        {
            return BadRequest(new { message = "Full name is required." });
        }

        if (await _context.Users.AnyAsync(u => u.Email == email))
        {
            return Conflict(new { message = "An account with this email already exists. Please sign in instead." });
        }

        var now = DateTime.UtcNow;
        var (_, browser) = ClientPrivacyHelper.ParseUserAgent(Request.Headers["User-Agent"].ToString());
        var sessionId = Request.Headers["X-Session-Id"].FirstOrDefault()?.Trim();
        var phone = Truncate(request.Phone, 50);

        var user = new User
        {
            FullName = fullName.Length > 100 ? fullName[..100] : fullName,
            Email = email.Length > 200 ? email[..200] : email,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
            Role = "Customer",
            AuthProvider = "Local",
            Phone = phone,
            LastSeenAt = now,
            LastActiveAt = now,
            LastBrowser = browser,
            LastSessionId = Truncate(sessionId, 100),
            CreatedAt = now
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        await EnsureCustomerRecordAsync(user.FullName, user.Email, "Website Signup", browser, phone);

        return Ok(BuildAuthResponse(user));
    }

    // POST: api/auth/customer/login (Storefront customer login)
    [HttpPost("customer/login")]
    public async Task<ActionResult<AuthResponse>> CustomerLogin([FromBody] LoginRequest request)
    {
        var email = request.Email.Trim().ToLower();
        var user = await _context.Users.FirstOrDefaultAsync(u => u.Email == email);

        if (user == null)
        {
            return Unauthorized(new { message = "Invalid email or password." });
        }

        if (string.IsNullOrWhiteSpace(user.PasswordHash))
        {
            return Unauthorized(new
            {
                message = "This account was created with Google Sign-In. Please click \"Continue with Google\" to sign in."
            });
        }

        if (!BCrypt.Net.BCrypt.Verify(request.Password, user.PasswordHash))
        {
            return Unauthorized(new { message = "Invalid email or password." });
        }

        var browser = await StampUserActivityAsync(user, force: true);
        if (string.Equals(user.Role, "Customer", StringComparison.OrdinalIgnoreCase))
        {
            await EnsureCustomerRecordAsync(user.FullName, user.Email, "Website Signup", browser);
        }

        return Ok(BuildAuthResponse(user));
    }

    // GET: api/auth/config (Public storefront auth configuration)
    [HttpGet("config")]
    public ActionResult<object> GetAuthConfig()
    {
        var configuredClientId = GetConfiguredGoogleClientId();
        return Ok(new
        {
            googleEnabled = !string.IsNullOrWhiteSpace(configuredClientId),
            googleClientId = configuredClientId ?? string.Empty
        });
    }

    // POST: api/auth/google (Google Identity Services ID token or OAuth2 access token sign-in / sign-up)
    [HttpPost("google")]
    public async Task<ActionResult<AuthResponse>> GoogleLogin([FromBody] GoogleAuthRequest request)
    {
        var idToken = (request.IdToken ?? request.Credential ?? string.Empty).Trim();
        var accessToken = (request.AccessToken ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(idToken) && string.IsNullOrWhiteSpace(accessToken))
        {
            return BadRequest(new { message = "Google credential token is required." });
        }

        var configuredClientId = GetConfiguredGoogleClientId();

        if (string.IsNullOrWhiteSpace(configuredClientId))
        {
            return StatusCode(503, new
            {
                message = "Google Sign-In is not configured on the server yet. Set GOOGLE_CLIENT_ID in .env."
            });
        }

        using var client = _httpClientFactory.CreateClient();
        string? email = null;
        bool emailVerified = false;
        string? sub = null;
        string? name = null;
        string? picture = null;

        if (!string.IsNullOrWhiteSpace(idToken))
        {
            var verifyUrl = $"https://oauth2.googleapis.com/tokeninfo?id_token={Uri.EscapeDataString(idToken)}";
            HttpResponseMessage googleRes;
            try
            {
                googleRes = await client.GetAsync(verifyUrl);
            }
            catch (Exception)
            {
                return StatusCode(502, new { message = "Unable to verify Google token with Google servers." });
            }

            if (!googleRes.IsSuccessStatusCode)
            {
                return Unauthorized(new { message = "Invalid or expired Google credential." });
            }

            var payloadJson = await googleRes.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(payloadJson);
            var root = doc.RootElement;

            var aud = root.TryGetProperty("aud", out var audProp) ? audProp.GetString() : null;
            if (!string.Equals(aud, configuredClientId, StringComparison.Ordinal))
            {
                return Unauthorized(new { message = "Google token audience does not match this application." });
            }

            (email, emailVerified, sub, name, picture) = ExtractGoogleProfileClaims(root);
        }
        else
        {
            var tokenInfoUrl = $"https://oauth2.googleapis.com/tokeninfo?access_token={Uri.EscapeDataString(accessToken)}";
            HttpResponseMessage tokenInfoRes;
            try
            {
                tokenInfoRes = await client.GetAsync(tokenInfoUrl);
            }
            catch (Exception)
            {
                return StatusCode(502, new { message = "Unable to verify Google access token with Google servers." });
            }

            if (!tokenInfoRes.IsSuccessStatusCode)
            {
                return Unauthorized(new { message = "Invalid or expired Google access token." });
            }

            var tokenInfoJson = await tokenInfoRes.Content.ReadAsStringAsync();
            using var tokenDoc = JsonDocument.Parse(tokenInfoJson);
            var tokenRoot = tokenDoc.RootElement;
            var aud = tokenRoot.TryGetProperty("aud", out var audProp) ? audProp.GetString() : null;
            if (!string.Equals(aud, configuredClientId, StringComparison.Ordinal))
            {
                return Unauthorized(new { message = "Google token audience does not match this application." });
            }

            using var userReq = new HttpRequestMessage(HttpMethod.Get, "https://www.googleapis.com/oauth2/v3/userinfo");
            userReq.Headers.Authorization = new System.Net.Http.Headers.AuthenticationHeaderValue("Bearer", accessToken);
            HttpResponseMessage userInfoRes;
            try
            {
                userInfoRes = await client.SendAsync(userReq);
            }
            catch (Exception)
            {
                return StatusCode(502, new { message = "Unable to fetch Google profile information." });
            }

            if (!userInfoRes.IsSuccessStatusCode)
            {
                return Unauthorized(new { message = "Unable to retrieve Google account profile." });
            }

            var userInfoJson = await userInfoRes.Content.ReadAsStringAsync();
            using var userDoc = JsonDocument.Parse(userInfoJson);
            (email, emailVerified, sub, name, picture) = ExtractGoogleProfileClaims(userDoc.RootElement);
        }

        if (!emailVerified || string.IsNullOrWhiteSpace(email))
        {
            return Unauthorized(new { message = "Google account email is missing or not verified." });
        }

        if (string.IsNullOrWhiteSpace(name))
        {
            name = email.Split('@')[0];
        }

        if (!string.IsNullOrWhiteSpace(sub) && sub.Length > 128) sub = sub[..128];
        if (!string.IsNullOrWhiteSpace(picture) && picture.Length > 500) picture = picture[..500];
        if (name.Length > 100) name = name[..100];
        if (email.Length > 200) email = email[..200];

        User? user = null;
        if (!string.IsNullOrWhiteSpace(sub))
        {
            user = await _context.Users.FirstOrDefaultAsync(u => u.GoogleSubjectId == sub);
        }
        if (user == null)
        {
            user = await _context.Users.FirstOrDefaultAsync(u => u.Email == email);
        }

        var now = DateTime.UtcNow;
        var (_, browser) = ClientPrivacyHelper.ParseUserAgent(Request.Headers["User-Agent"].ToString());
        var sessionId = Truncate(Request.Headers["X-Session-Id"].FirstOrDefault(), 100);

        if (user == null)
        {
            user = new User
            {
                FullName = name,
                Email = email,
                PasswordHash = string.Empty,
                Role = "Customer",
                AuthProvider = "Google",
                GoogleSubjectId = sub,
                AvatarUrl = picture,
                LastSeenAt = now,
                LastActiveAt = now,
                LastBrowser = browser,
                LastSessionId = sessionId,
                CreatedAt = now
            };
            _context.Users.Add(user);
            await _context.SaveChangesAsync();
        }
        else
        {
            var changed = false;
            if (!string.IsNullOrWhiteSpace(sub) && string.IsNullOrWhiteSpace(user.GoogleSubjectId))
            {
                user.GoogleSubjectId = sub;
                changed = true;
            }
            if (!string.IsNullOrWhiteSpace(picture) && user.AvatarUrl != picture)
            {
                user.AvatarUrl = picture;
                changed = true;
            }
            if (string.IsNullOrWhiteSpace(user.FullName) && !string.IsNullOrWhiteSpace(name))
            {
                user.FullName = name;
                changed = true;
            }
            user.LastSeenAt = now;
            user.LastActiveAt = now;
            user.LastBrowser = browser;
            if (!string.IsNullOrWhiteSpace(sessionId))
            {
                user.LastSessionId = sessionId;
            }
            changed = true;
            if (changed)
            {
                await _context.SaveChangesAsync();
            }
        }

        if (string.Equals(user.Role, "Customer", StringComparison.OrdinalIgnoreCase))
        {
            await EnsureCustomerRecordAsync(user.FullName, user.Email, "Google Sign-In", browser);
        }

        return Ok(BuildAuthResponse(user));
    }

    // GET: api/auth/me
    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<object>> GetMe()
    {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(idStr, out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users.FindAsync(userId);
        if (user == null)
        {
            return NotFound();
        }

        await StampUserActivityAsync(user, force: false);

        return Ok(new
        {
            fullName = user.FullName,
            email = user.Email,
            role = user.Role,
            authProvider = user.AuthProvider,
            avatarUrl = user.AvatarUrl,
            phone = user.Phone,
            lastSeenAt = user.LastSeenAt,
            lastActiveAt = user.LastActiveAt,
            lastBrowser = user.LastBrowser
        });
    }

    // PUT: api/auth/me
    [Authorize]
    [HttpPut("me")]
    public async Task<ActionResult<object>> UpdateMe([FromBody] UpdateProfileRequest request)
    {
        var idStr = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(idStr, out var userId))
        {
            return Unauthorized();
        }

        var user = await _context.Users.FindAsync(userId);
        if (user == null)
        {
            return NotFound();
        }

        if (!string.IsNullOrWhiteSpace(request.FullName))
        {
            user.FullName = Truncate(request.FullName, 100)!;
        }
        if (request.Phone != null)
        {
            user.Phone = Truncate(request.Phone, 50);
        }

        await _context.SaveChangesAsync();

        if (string.Equals(user.Role, "Customer", StringComparison.OrdinalIgnoreCase))
        {
            var (_, browser) = ClientPrivacyHelper.ParseUserAgent(Request.Headers["User-Agent"].ToString());
            await EnsureCustomerRecordAsync(user.FullName, user.Email, user.AuthProvider == "Google" ? "Google Sign-In" : "Website Signup", browser, user.Phone);
        }

        return Ok(new
        {
            fullName = user.FullName,
            email = user.Email,
            role = user.Role,
            authProvider = user.AuthProvider,
            avatarUrl = user.AvatarUrl,
            phone = user.Phone
        });
    }

    private static (string? email, bool emailVerified, string? sub, string? name, string? picture) ExtractGoogleProfileClaims(JsonElement root)
    {
        var emailVerified = false;
        if (root.TryGetProperty("email_verified", out var evProp))
        {
            emailVerified = evProp.ValueKind == JsonValueKind.True
                || (evProp.ValueKind == JsonValueKind.String && string.Equals(evProp.GetString(), "true", StringComparison.OrdinalIgnoreCase));
        }

        var email = root.TryGetProperty("email", out var emailProp) ? emailProp.GetString()?.Trim().ToLower() : null;
        var sub = root.TryGetProperty("sub", out var subProp) ? subProp.GetString()?.Trim() : null;
        var name = root.TryGetProperty("name", out var nameProp) ? nameProp.GetString()?.Trim() : null;
        var picture = root.TryGetProperty("picture", out var picProp) ? picProp.GetString()?.Trim() : null;
        return (email, emailVerified, sub, name, picture);
    }

    private string? GetConfiguredGoogleClientId()
    {
        var candidates = new[]
        {
            _configuration["Google:ClientId"],
            Environment.GetEnvironmentVariable("GOOGLE_CLIENT_ID"),
            Environment.GetEnvironmentVariable("VITE_GOOGLE_CLIENT_ID")
        };

        foreach (var raw in candidates)
        {
            var trimmed = raw?.Trim();
            if (string.IsNullOrWhiteSpace(trimmed)) continue;
            if (trimmed.StartsWith("your_", StringComparison.OrdinalIgnoreCase)) continue;
            if (trimmed.Contains("your_google_oauth", StringComparison.OrdinalIgnoreCase)) continue;
            return trimmed;
        }

        return null;
    }

    private static readonly TimeSpan ActivityThrottleInterval = TimeSpan.FromMinutes(20);

    private static string? Truncate(string? value, int maxLen)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var trimmed = value.Trim();
        return trimmed.Length > maxLen ? trimmed[..maxLen] : trimmed;
    }

    private async Task<string> StampUserActivityAsync(User user, bool force)
    {
        var now = DateTime.UtcNow;
        var (_, browser) = ClientPrivacyHelper.ParseUserAgent(Request.Headers["User-Agent"].ToString());
        var sessionId = Truncate(Request.Headers["X-Session-Id"].FirstOrDefault(), 100);

        var sessionChanged = !string.IsNullOrWhiteSpace(sessionId) &&
            !string.Equals(user.LastSessionId, sessionId, StringComparison.Ordinal);
        var intervalElapsed = user.LastSeenAt == null || (now - user.LastSeenAt.Value) >= ActivityThrottleInterval;

        if (!force && !sessionChanged && !intervalElapsed)
        {
            return browser;
        }

        user.LastSeenAt = now;
        user.LastActiveAt = now;
        user.LastBrowser = browser;
        if (!string.IsNullOrWhiteSpace(sessionId))
        {
            user.LastSessionId = sessionId;
        }
        await _context.SaveChangesAsync();

        var normalizedEmail = user.Email.Trim().ToLower();
        var customer = await _context.Customers
            .FirstOrDefaultAsync(c => c.Email != null && c.Email.ToLower() == normalizedEmail);
        if (customer != null)
        {
            customer.LastActiveAt = now;
            customer.LastBrowser = browser;
            customer.UpdatedAt = now;
            await _context.SaveChangesAsync();
        }

        return browser;
    }

    private async Task EnsureCustomerRecordAsync(string fullName, string email, string source, string? browser = null, string? phone = null)
    {
        var normalizedEmail = email.Trim().ToLower();
        var trimmedName = fullName.Trim();
        var truncatedName = trimmedName.Length > 150 ? trimmedName[..150] : trimmedName;
        var truncatedEmail = normalizedEmail.Length > 150 ? normalizedEmail[..150] : normalizedEmail;
        var truncatedPhone = Truncate(phone, 50);
        var now = DateTime.UtcNow;

        var existingCustomer = await _context.Customers
            .FirstOrDefaultAsync(c => c.Email != null && c.Email.ToLower() == truncatedEmail);

        if (existingCustomer != null)
        {
            var changed = false;
            if (!string.IsNullOrWhiteSpace(truncatedName) &&
                (string.IsNullOrWhiteSpace(existingCustomer.FullName) ||
                 existingCustomer.FullName.Equals("WhatsApp Guest Customer", StringComparison.OrdinalIgnoreCase) ||
                 existingCustomer.FullName.Equals("Website Visitor", StringComparison.OrdinalIgnoreCase)))
            {
                existingCustomer.FullName = truncatedName;
                changed = true;
            }
            if (!string.IsNullOrWhiteSpace(truncatedPhone) && existingCustomer.Phone != truncatedPhone)
            {
                existingCustomer.Phone = truncatedPhone;
                changed = true;
            }
            if (string.IsNullOrWhiteSpace(existingCustomer.Source))
            {
                existingCustomer.Source = source;
                changed = true;
            }
            if (existingCustomer.LastActiveAt == null || (now - existingCustomer.LastActiveAt.Value) >= ActivityThrottleInterval)
            {
                existingCustomer.LastActiveAt = now;
                if (!string.IsNullOrWhiteSpace(browser)) existingCustomer.LastBrowser = browser;
                changed = true;
            }
            if (changed)
            {
                existingCustomer.UpdatedAt = now;
                await _context.SaveChangesAsync();
            }
            return;
        }

        _context.Customers.Add(new Customer
        {
            FullName = truncatedName,
            Phone = truncatedPhone,
            Email = truncatedEmail,
            Source = source,
            LastActiveAt = now,
            LastBrowser = Truncate(browser, 80),
            TotalOrders = 0,
            TotalSpent = 0m,
            CreatedAt = now,
            UpdatedAt = now
        });
        await _context.SaveChangesAsync();
    }

    private AuthResponse BuildAuthResponse(User user)
    {
        return new AuthResponse
        {
            Token = GenerateJwtToken(user),
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role,
            AuthProvider = user.AuthProvider,
            AvatarUrl = user.AvatarUrl,
            Phone = user.Phone
        };
    }

    private string GenerateJwtToken(User user)
    {
        var jwtSettings = _configuration.GetSection("Jwt");
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSettings["Key"]!));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new Claim(ClaimTypes.Email, user.Email),
            new Claim(ClaimTypes.Name, user.FullName),
            new Claim(ClaimTypes.Role, user.Role)
        };

        var expireHours = double.TryParse(jwtSettings["ExpireHours"], out var hrs) && hrs > 0 ? hrs : 24;

        var token = new JwtSecurityToken(
            issuer: jwtSettings["Issuer"],
            audience: jwtSettings["Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddHours(expireHours),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
