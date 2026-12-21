
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using System.Text;
using AlRafaApi.Config;
using AlRafaApi.Data;
using AlRafaApi.Services;

// Load environment variables from .env (checks current dir and parent repo root)
DotEnvLoader.Load();

var builder = WebApplication.CreateBuilder(args);

// Read listening port from PORT environment variable (equivalent to process.env.PORT)
var portEnv = Environment.GetEnvironmentVariable("PORT");
var hasCliUrls = args.Any(a => a.StartsWith("--urls", StringComparison.OrdinalIgnoreCase));
if (!hasCliUrls && !string.IsNullOrWhiteSpace(portEnv) && int.TryParse(portEnv.Trim(), out var port) && port > 0)
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}

// Add services
builder.Services.AddControllers();
builder.Services.AddHttpClient();
builder.Services.AddHostedService<LogRetentionCleanupService>();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();

// Configure PostgreSQL (supports ConnectionStrings__DefaultConnection or Render DATABASE_URL)
var connectionString = JwtSettings.ResolveConnectionString(builder.Configuration);

if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "Connection string 'DefaultConnection' is missing. " +
        "Set ConnectionStrings__DefaultConnection or DATABASE_URL in .env or environment variables.");
}

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString));

// Configure JWT Authentication (supports Jwt__Key / JWT_KEY / JWT_SECRET + safe Render fallback)
var jwtSettings = JwtSettings.Resolve(builder.Configuration);
builder.Services.AddSingleton(jwtSettings);

if (jwtSettings.IsEphemeralKey)
{
    Console.WriteLine("[Startup Warning] Jwt__Key was not set in environment variables. Using an ephemeral runtime signing key — set Jwt__Key (32+ chars) in Render Environment Variables so login tokens stay valid across restarts.");
}

var key = Encoding.UTF8.GetBytes(jwtSettings.Key);

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme =
        JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme =
        JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = jwtSettings.Issuer,
        ValidAudience = jwtSettings.Audience,
        IssuerSigningKey = new SymmetricSecurityKey(key)
    };
});

builder.Services.AddAuthorization();

// Configure CORS
var configuredOrigins = builder.Configuration
    .GetSection("Cors:AllowedOrigins")
    .Get<string[]>() ?? Array.Empty<string>();

var defaultOrigins = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

foreach (var origin in configuredOrigins)
{
    if (!string.IsNullOrWhiteSpace(origin))
        defaultOrigins.Add(origin.Trim());
}

var corsEnv = Environment.GetEnvironmentVariable("CORS_ALLOWED_ORIGINS");
if (!string.IsNullOrWhiteSpace(corsEnv))
{
    foreach (var origin in corsEnv.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
    {
        defaultOrigins.Add(origin);
    }
}

foreach (var urlVar in new[] { "VITE_STORE_URL", "VITE_ADMIN_URL" })
{
    var urlVal = Environment.GetEnvironmentVariable(urlVar);
    if (!string.IsNullOrWhiteSpace(urlVal))
        defaultOrigins.Add(urlVal.Trim().TrimEnd('/'));
}

// Local fallback if no CORS origins are specified in .env
if (defaultOrigins.Count == 0)
{
    defaultOrigins.Add("http://localhost:5173");
    defaultOrigins.Add("http://localhost:5174");
}

builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowReactApp", policy =>
    {
        policy.SetIsOriginAllowed(origin =>
        {
            if (string.IsNullOrWhiteSpace(origin)) return false;
            if (defaultOrigins.Contains(origin)) return true;

            // Allow any Vercel deployment preview or production domain
            if (Uri.TryCreate(origin, UriKind.Absolute, out var uri))
            {
                if (uri.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
                    uri.Host.EndsWith(".vercel.app", StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }
            }

            return false;
        })
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials();
    });
});

var app = builder.Build();

// Apply EF Core migrations and synchronize PostgreSQL sequences on startup
using (var scope = app.Services.CreateScope())
{
    try
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Database.Migrate();

        // Ensure PostgreSQL identity sequences match seeded data and required columns exist
        db.Database.ExecuteSqlRaw(@"
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'Products') THEN
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Products' AND column_name = 'WeightPrices') THEN
                        ALTER TABLE ""Products"" ADD COLUMN ""WeightPrices"" VARCHAR(8000) DEFAULT '';
                    ELSE
                        ALTER TABLE ""Products"" ALTER COLUMN ""WeightPrices"" TYPE VARCHAR(8000);
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Products' AND column_name = 'ProdVarients_Pricing') THEN
                        ALTER TABLE ""Products"" ADD COLUMN ""ProdVarients_Pricing"" VARCHAR(8000) DEFAULT '';
                    ELSE
                        ALTER TABLE ""Products"" ALTER COLUMN ""ProdVarients_Pricing"" TYPE VARCHAR(8000);
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Products' AND column_name = 'ProdImg') THEN
                        ALTER TABLE ""Products"" ADD COLUMN ""ProdImg"" VARCHAR(2000) DEFAULT '';
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Products' AND column_name = 'Highlight') THEN
                        ALTER TABLE ""Products"" ADD COLUMN ""Highlight"" VARCHAR(100) DEFAULT '';
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Products' AND column_name = 'OriginalPrice') THEN
                        ALTER TABLE ""Products"" ADD COLUMN ""OriginalPrice"" NUMERIC(18,2) NULL;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Products' AND column_name = 'StockQuantity') THEN
                        ALTER TABLE ""Products"" ADD COLUMN ""StockQuantity"" INTEGER DEFAULT 0;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Products' AND column_name = 'category_Id') THEN
                        ALTER TABLE ""Products"" ADD COLUMN ""category_Id"" INTEGER NULL;
                    END IF;

                    -- Ensure Categories table exists with category_Id primary key and category_name
                    CREATE TABLE IF NOT EXISTS ""Categories"" (
                        ""category_Id"" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                        ""category_name"" character varying(150) NOT NULL,
                        ""category_nameAr"" character varying(150) NULL,
                        ""created_at"" timestamp with time zone NOT NULL DEFAULT NOW(),
                        CONSTRAINT ""UQ_Categories_category_name"" UNIQUE (""category_name"")
                    );

                    -- Populate Categories with unique categories from Products if empty
                    INSERT INTO ""Categories"" (""category_name"")
                    SELECT DISTINCT ""Category""
                    FROM ""Products""
                    WHERE ""Category"" IS NOT NULL AND ""Category"" <> ''
                    ON CONFLICT (""category_name"") DO NOTHING;

                    -- Link category_Id in Products from Categories table
                    UPDATE ""Products"" p
                    SET ""category_Id"" = c.""category_Id""
                    FROM ""Categories"" c
                    WHERE p.""category_Id"" IS NULL AND LOWER(p.""Category"") = LOWER(c.""category_name"");

                    -- Sync existing fields between legacy and newly requested property names
                    UPDATE ""Products"" SET ""ProdVarients_Pricing"" = ""WeightPrices"" WHERE (""ProdVarients_Pricing"" IS NULL OR ""ProdVarients_Pricing"" = '') AND (""WeightPrices"" IS NOT NULL AND ""WeightPrices"" <> '');
                    UPDATE ""Products"" SET ""WeightPrices"" = ""ProdVarients_Pricing"" WHERE (""WeightPrices"" IS NULL OR ""WeightPrices"" = '') AND (""ProdVarients_Pricing"" IS NOT NULL AND ""ProdVarients_Pricing"" <> '');
                    UPDATE ""Products"" SET ""ProdImg"" = ""ImageUrl"" WHERE (""ProdImg"" IS NULL OR ""ProdImg"" = '') AND (""ImageUrl"" IS NOT NULL AND ""ImageUrl"" <> '');
                    UPDATE ""Products"" SET ""ImageUrl"" = ""ProdImg"" WHERE (""ImageUrl"" IS NULL OR ""ImageUrl"" = '') AND (""ProdImg"" IS NOT NULL AND ""ProdImg"" <> '');
                    UPDATE ""Products"" SET ""Highlight"" = ""Tag"" WHERE (""Highlight"" IS NULL OR ""Highlight"" = '') AND (""Tag"" IS NOT NULL AND ""Tag"" <> '');
                    UPDATE ""Products"" SET ""Tag"" = ""Highlight"" WHERE (""Tag"" IS NULL OR ""Tag"" = '') AND (""Highlight"" IS NOT NULL AND ""Highlight"" <> '');

                    PERFORM setval(
                        pg_get_serial_sequence('""Products""', 'Id'),
                        COALESCE((SELECT MAX(""Id"") FROM ""Products""), 1),
                        true
                    );
                    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'Categories') THEN
                        PERFORM setval(
                            pg_get_serial_sequence('""Categories""', 'category_Id'),
                            COALESCE((SELECT MAX(""category_Id"") FROM ""Categories""), 1),
                            true
                        );
                    END IF;
                END IF;
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'Users') THEN
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'Role') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""Role"" character varying(30) NOT NULL DEFAULT 'Admin';
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'AuthProvider') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""AuthProvider"" character varying(30) NOT NULL DEFAULT 'Local';
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'GoogleSubjectId') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""GoogleSubjectId"" character varying(128) NULL;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'AvatarUrl') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""AvatarUrl"" character varying(500) NULL;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'Phone') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""Phone"" character varying(50) NULL;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'last_seen_at') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""last_seen_at"" timestamp with time zone NULL;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'last_active_at') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""last_active_at"" timestamp with time zone NULL;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'last_browser') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""last_browser"" character varying(80) NULL;
                    END IF;
                    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Users' AND column_name = 'last_session_id') THEN
                        ALTER TABLE ""Users"" ADD COLUMN ""last_session_id"" character varying(100) NULL;
                    END IF;
                    CREATE INDEX IF NOT EXISTS ""IX_Users_GoogleSubjectId"" ON ""Users"" (""GoogleSubjectId"");
                    PERFORM setval(
                        pg_get_serial_sequence('""Users""', 'Id'),
                        COALESCE((SELECT MAX(""Id"") FROM ""Users""), 1),
                        true
                    );
                END IF;

                -- Ensure Customers table exists
                CREATE TABLE IF NOT EXISTS ""Customers"" (
                    ""Id"" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                    ""FullName"" character varying(150) NOT NULL,
                    ""Phone"" character varying(50) NULL,
                    ""Email"" character varying(150) NULL,
                    ""DeliveryAddress"" character varying(500) NULL,
                    ""Notes"" character varying(1000) NULL,
                    ""Source"" character varying(80) NOT NULL DEFAULT 'Website',
                    ""LastOrderedItems"" character varying(4000) NULL,
                    ""TotalOrders"" integer NOT NULL DEFAULT 0,
                    ""TotalSpent"" numeric(18,2) NOT NULL DEFAULT 0,
                    ""LastOrderAt"" timestamp with time zone NULL,
                    ""CreatedAt"" timestamp with time zone NOT NULL DEFAULT NOW(),
                    ""UpdatedAt"" timestamp with time zone NOT NULL DEFAULT NOW()
                );

                IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Customers' AND column_name = 'last_active_at') THEN
                    ALTER TABLE ""Customers"" ADD COLUMN ""last_active_at"" timestamp with time zone NULL;
                END IF;
                IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'Customers' AND column_name = 'last_browser') THEN
                    ALTER TABLE ""Customers"" ADD COLUMN ""last_browser"" character varying(80) NULL;
                END IF;

                -- Ensure WebsiteVisitors table exists
                CREATE TABLE IF NOT EXISTS ""WebsiteVisitors"" (
                    ""Id"" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                    ""SessionId"" character varying(100) NOT NULL,
                    ""PagePath"" character varying(300) NOT NULL DEFAULT '/',
                    ""PageTitle"" character varying(200) NULL,
                    ""Referrer"" character varying(500) NULL,
                    ""Language"" character varying(10) NOT NULL DEFAULT 'en',
                    ""DeviceType"" character varying(50) NOT NULL DEFAULT 'Desktop',
                    ""Browser"" character varying(80) NOT NULL DEFAULT 'Unknown',
                    ""UserAgent"" character varying(500) NULL,
                    ""IpAddress"" character varying(64) NULL,
                    ""CustomerName"" character varying(150) NULL,
                    ""EventType"" character varying(60) NOT NULL DEFAULT 'PageView',
                    ""EventDetails"" character varying(500) NULL,
                    ""Notes"" character varying(500) NULL,
                    ""VisitedAt"" timestamp with time zone NOT NULL DEFAULT NOW(),
                    ""UpdatedAt"" timestamp with time zone NOT NULL DEFAULT NOW()
                );

                IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'WebsiteVisitors' AND column_name = 'Notes') THEN
                    ALTER TABLE ""WebsiteVisitors"" ADD COLUMN ""Notes"" character varying(500) NULL;
                END IF;
                IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'WebsiteVisitors' AND column_name = 'UpdatedAt') THEN
                    ALTER TABLE ""WebsiteVisitors"" ADD COLUMN ""UpdatedAt"" timestamp with time zone NOT NULL DEFAULT NOW();
                END IF;

                CREATE INDEX IF NOT EXISTS ""IX_Customers_Email"" ON ""Customers"" (""Email"");
                CREATE INDEX IF NOT EXISTS ""IX_Customers_Phone"" ON ""Customers"" (""Phone"");
                CREATE INDEX IF NOT EXISTS ""IX_WebsiteVisitors_SessionId"" ON ""WebsiteVisitors"" (""SessionId"");
                CREATE INDEX IF NOT EXISTS ""IX_WebsiteVisitors_VisitedAt"" ON ""WebsiteVisitors"" (""VisitedAt"");

                CREATE TABLE IF NOT EXISTS ""WhatsAppOfferLogs"" (
                    ""Id"" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                    ""OfferTitle"" character varying(150) NOT NULL,
                    ""MessageBody"" character varying(2000) NOT NULL,
                    ""RecipientName"" character varying(150) NOT NULL,
                    ""RecipientPhone"" character varying(50) NOT NULL,
                    ""RecipientEmail"" character varying(200) NULL,
                    ""AudienceSegment"" character varying(60) NOT NULL DEFAULT 'Customer',
                    ""DeliveryMode"" character varying(40) NOT NULL DEFAULT 'WhatsAppWeb',
                    ""Status"" character varying(40) NOT NULL DEFAULT 'Opened',
                    ""ErrorDetails"" character varying(500) NULL,
                    ""CustomerId"" integer NULL,
                    ""UserId"" integer NULL,
                    ""SentAt"" timestamp with time zone NOT NULL DEFAULT NOW()
                );
                CREATE INDEX IF NOT EXISTS ""IX_WhatsAppOfferLogs_SentAt"" ON ""WhatsAppOfferLogs"" (""SentAt"");
                CREATE INDEX IF NOT EXISTS ""IX_WhatsAppOfferLogs_RecipientPhone"" ON ""WhatsAppOfferLogs"" (""RecipientPhone"");
            END $$;
        ");

        var retentionDays = LogRetentionCleanupService.GetRetentionDays(app.Configuration);
        var cutoff = DateTime.UtcNow.AddDays(-retentionDays);
        db.WebsiteVisitors
            .Where(v => v.UpdatedAt < cutoff && v.VisitedAt < cutoff)
            .ExecuteDelete();
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Startup] Database initialization note: {ex.Message}");
    }
}

// Configure pipeline
// if (app.Environment.IsDevelopment())
// {
//     app.UseSwagger();
//     app.UseSwaggerUI();
// }
app.UseSwagger();
app.UseSwaggerUI();
app.UseCors("AllowReactApp");
app.UseStaticFiles();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
