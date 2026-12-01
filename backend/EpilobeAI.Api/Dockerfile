# syntax=docker/dockerfile:1

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY EpilobeAI.Api.csproj ./
RUN dotnet restore EpilobeAI.Api.csproj
COPY . .
RUN dotnet publish EpilobeAI.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
# Utilisateur non-root fourni par l'image .NET 8 (UID expose via $APP_UID) : on lui donne la
# propriete de /app pour qu'il puisse quand meme creer ses sous-dossiers a l'execution
# (wwwroot/uploads, App_Data/imports -- voir NotesController/ProfilController/VisagesController/
# ImportArchiveService), au lieu de tourner en root dans le conteneur.
RUN chown $APP_UID /app
# Http uniquement : pas de certificat HTTPS a gerer dans le conteneur. Le cookie d'authentification
# (voir Jwt:CookieSecure, AuthCookieService.cs) s'adapte en consequence via la config du service.
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
COPY --from=build --chown=$APP_UID /app/publish .
USER $APP_UID
ENTRYPOINT ["dotnet", "EpilobeAI.Api.dll"]
