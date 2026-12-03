namespace AlRafaApi.Config;

public static class DotEnvLoader
{
    /// <summary>
    /// Searches for .env files starting from the current working directory and application base directory
    /// upward toward the repository root, and populates Environment variables if not already defined.
    /// </summary>
    public static void Load()
    {
        var candidateDirs = new[]
        {
            Directory.GetCurrentDirectory(),
            AppContext.BaseDirectory
        };

        var loadedFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        foreach (var startDir in candidateDirs)
        {
            var dir = new DirectoryInfo(startDir);
            while (dir != null)
            {
                var envPath = Path.Combine(dir.FullName, ".env");
                if (File.Exists(envPath) && loadedFiles.Add(Path.GetFullPath(envPath)))
                {
                    LoadFile(envPath);
                }
                dir = dir.Parent;
            }
        }
    }

    private static void LoadFile(string filePath)
    {
        foreach (var rawLine in File.ReadAllLines(filePath))
        {
            var line = rawLine.Trim();
            if (string.IsNullOrEmpty(line) || line.StartsWith('#'))
                continue;

            if (line.StartsWith("export ", StringComparison.OrdinalIgnoreCase))
                line = line.Substring(7).TrimStart();

            var separatorIndex = line.IndexOf('=');
            if (separatorIndex <= 0)
                continue;

            var key = line.Substring(0, separatorIndex).Trim();
            var value = line.Substring(separatorIndex + 1).Trim();

            if (value.Length >= 2 &&
                ((value.StartsWith('"') && value.EndsWith('"')) ||
                 (value.StartsWith('\'') && value.EndsWith('\''))))
            {
                value = value.Substring(1, value.Length - 2);
            }

            // Do not overwrite environment variables already provided by the OS/container (e.g. Render, Docker)
            if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable(key)))
            {
                Environment.SetEnvironmentVariable(key, value);
            }
        }
    }
}
