using System.ComponentModel.DataAnnotations;

namespace AlRafaApi.Models;

public class LoginRequest
{
    [Required]
    [EmailAddress]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;
}

public class SignupRequest
{
    [Required]
    [MaxLength(100)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    [MaxLength(200)]
    public string Email { get; set; } = string.Empty;

    [Required]
    [MinLength(6)]
    public string Password { get; set; } = string.Empty;

    [MaxLength(50)]
    public string? Phone { get; set; }
}

public class UpdateProfileRequest
{
    [MaxLength(100)]
    public string? FullName { get; set; }

    [MaxLength(50)]
    public string? Phone { get; set; }
}

public class GoogleAuthRequest
{
    public string? IdToken { get; set; }
    public string? Credential { get; set; }
    public string? AccessToken { get; set; }
}

public class AuthResponse
{
    public string Token { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = "Customer";
    public string AuthProvider { get; set; } = "Local";
    public string? AvatarUrl { get; set; }
    public string? Phone { get; set; }
}
