# Build stage
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build

WORKDIR /src

COPY *.csproj ./
RUN dotnet restore

COPY . .
RUN dotnet publish -c Release --no-restore -o /app/publish

# Runtime stage
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final

WORKDIR /app

# Constrain .NET GC & memory mapping for 512MB-1GB Linux cloud containers (Render / AWS)
ENV DOTNET_GCServer=0 \
    DOTNET_GCHeapHardLimitPercent=65 \
    DOTNET_EnableWriteXorExecute=0 \
    COMPlus_EnableDiagnostics=0 \
    ASPNETCORE_ENVIRONMENT=Production

COPY --from=build /app/publish .

ENTRYPOINT ["dotnet", "AlRafaApi.dll"]
