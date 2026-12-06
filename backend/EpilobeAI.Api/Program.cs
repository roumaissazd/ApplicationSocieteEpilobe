using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Services;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "Bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Entrer le token JWT obtenu via /api/Auth/login",
    });
    options.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection")));

builder.Services.AddScoped<IClientImportService, ClientImportService>();
builder.Services.AddScoped<IContactImportService, ContactImportService>();
builder.Services.AddScoped<IChauffeurDossierImportService, ChauffeurDossierImportService>();
builder.Services.AddScoped<IMissionImportService, MissionImportService>();
builder.Services.AddScoped<IJwtTokenService, JwtTokenService>();
builder.Services.AddScoped<IAuthCookieService, AuthCookieService>();
builder.Services.AddScoped<IEmailService, EmailService>();
builder.Services.AddScoped<IReservationImportService, ReservationImportService>();

// Face ID + Planification IA : clients du même service IA Python (ai-service/), authentifiés par clé partagée.
builder.Services.AddHttpClient<IFaceIdService, FaceIdService>((services, client) =>
{
    var config = services.GetRequiredService<IConfiguration>();
    client.BaseAddress = new Uri(config["AiService:BaseUrl"] ?? "http://127.0.0.1:8001");
    client.Timeout = TimeSpan.FromSeconds(config.GetValue("AiService:TimeoutSeconds", 20));
    client.DefaultRequestHeaders.Add("X-API-Key", config["AiService:ApiKey"] ?? "");
});
builder.Services.AddHttpClient<IPlanificationIaService, PlanificationIaService>((services, client) =>
{
    var config = services.GetRequiredService<IConfiguration>();
    client.BaseAddress = new Uri(config["AiService:BaseUrl"] ?? "http://127.0.0.1:8001");
    client.Timeout = TimeSpan.FromSeconds(config.GetValue("AiService:TimeoutSeconds", 20));
    client.DefaultRequestHeaders.Add("X-API-Key", config["AiService:ApiKey"] ?? "");
});
builder.Services.AddHttpClient<IPrevisionService, PrevisionService>((services, client) =>
{
    var config = services.GetRequiredService<IConfiguration>();
    client.BaseAddress = new Uri(config["AiService:BaseUrl"] ?? "http://127.0.0.1:8001");
    client.Timeout = TimeSpan.FromSeconds(config.GetValue("AiService:TimeoutSeconds", 20));
    client.DefaultRequestHeaders.Add("X-API-Key", config["AiService:ApiKey"] ?? "");
});
builder.Services.AddHttpClient<IResumeJourneeService, ResumeJourneeService>((services, client) =>
{
    var config = services.GetRequiredService<IConfiguration>();
    client.BaseAddress = new Uri(config["AiService:BaseUrl"] ?? "http://127.0.0.1:8001");
    client.Timeout = TimeSpan.FromSeconds(40);
    client.DefaultRequestHeaders.Add("X-API-Key", config["AiService:ApiKey"] ?? "");
});
builder.Services.AddHttpClient<IAssistantIaService, AssistantIaService>((services, client) =>
{
    var config = services.GetRequiredService<IConfiguration>();
    client.BaseAddress = new Uri(config["AiService:BaseUrl"] ?? "http://127.0.0.1:8001");
    // Un appel à l'assistant peut enchaîner plusieurs aller-retours LLM (voir DiscuterAsync) : plus
    // de marge que les autres clients IA.
    client.Timeout = TimeSpan.FromSeconds(config.GetValue("AiService:TimeoutSeconds", 20) * 2);
    client.DefaultRequestHeaders.Add("X-API-Key", config["AiService:ApiKey"] ?? "");
});
builder.Services.AddSingleton<IEmpreinteProtection, EmpreinteProtection>();

var jwtSection = builder.Configuration.GetSection("Jwt");
builder.Services
    .AddAuthentication(options =>
    {
        options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
        options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
    })
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtSection["Issuer"],
            ValidAudience = jwtSection["Audience"],
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSection["Key"]!)),
        };
        // Le token voyage en cookie httpOnly (voir AuthCookieService), plus dans le corps JSON de
        // connexion. Si le cookie est absent, on ne touche pas à context.Token : le comportement par
        // défaut (en-tête "Authorization: Bearer ...") reste disponible, utile pour tester l'API
        // directement (Swagger) sans passer par le frontend.
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                if (context.Request.Cookies.TryGetValue(AuthCookieService.NomCookie, out var token))
                {
                    context.Token = token;
                }
                return Task.CompletedTask;
            },
        };
    });

builder.Services.AddAuthorization();

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendReact", policy =>
    {
        policy.WithOrigins("http://localhost:5173", "http://localhost:5174", "https://epilobeai.local")
              .AllowAnyHeader()
              .AllowAnyMethod()
              // Nécessaire pour que le navigateur envoie le cookie d'authentification sur ces
              // origines cross-port (frontend :5173/:5174, backend :7194/:5190) — incompatible avec
              // un wildcard "*", mais on utilise déjà des origines explicites ci-dessus.
              .AllowCredentials();
    });
});

var app = builder.Build();

// Applique les migrations en attente au démarrage : nécessaire pour le conteneur Postgres de
// docker-compose, qui part d'une base vide à chaque premier lancement (idempotent — ne fait rien
// si la base est déjà à jour, comme en développement local habituel).
using (var scopeMigration = app.Services.CreateScope())
{
    scopeMigration.ServiceProvider.GetRequiredService<AppDbContext>().Database.Migrate();
}

if (args.Length >= 2 && args[0].Equals("import-clients", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var importService = scope.ServiceProvider.GetRequiredService<IClientImportService>();
    var count = await importService.ImportCsvAsync(args[1]);
    Console.WriteLine($"{count} clients importés.");
    return;
}

if (args.Length >= 2 && args[0].Equals("import-contacts", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var importService = scope.ServiceProvider.GetRequiredService<IContactImportService>();
    var result = await importService.ImportCsvAsync(args[1]);
    Console.WriteLine($"{result.Added} contacts ajoutés, {result.AlreadyPresent} déjà présents (ignorés), {result.Anonymes} comptes anonymisés exclus, {result.ClientsNonResolus} sans client correspondant.");
    return;
}

if (args.Length >= 1 && args[0].Equals("purge-contacts", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var count = await context.Database.ExecuteSqlRawAsync("DELETE FROM public.db_contact");
    Console.WriteLine($"{count} contacts supprimés.");
    return;
}

if (args.Length >= 2 && args[0].Equals("import-chauffeurs", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var importService = scope.ServiceProvider.GetRequiredService<IChauffeurDossierImportService>();
    var result = await importService.ImportCsvAsync(args[1]);
    Console.WriteLine($"{result.Added} dossiers chauffeur ajoutés, {result.AlreadyPresent} déjà présents (ignorés), {result.ChauffeursNonResolus} sans chauffeur correspondant dans db_chauffeur.");
    return;
}

if (args.Length >= 1 && args[0].Equals("purge-chauffeur-dossiers", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var count = await context.Database.ExecuteSqlRawAsync("DELETE FROM public.db_chauffeur_dossier");
    Console.WriteLine($"{count} dossiers chauffeur supprimés.");
    return;
}

if (args.Length >= 2 && args[0].Equals("import-missions", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var importService = scope.ServiceProvider.GetRequiredService<IMissionImportService>();
    var result = await importService.ImportCsvAsync(args[1]);
    Console.WriteLine($"{result.Added} missions ajoutées, {result.AlreadyPresent} déjà présentes (ignorées), {result.Ignorees} lignes ignorées (format invalide).");
    return;
}

if (args.Length >= 1 && args[0].Equals("purge-missions", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var count = await context.Database.ExecuteSqlRawAsync("DELETE FROM public.db_mission");
    Console.WriteLine($"{count} missions supprimées.");
    return;
}

// Retire de la file "à planifier" les réservations qui correspondent déjà à une course
// de l'historique (même dossier/date/heure/prise en charge) — utile après un import de CSV
// de réservations qui contenait en fait d'anciennes courses déjà réalisées.
if (args.Length >= 1 && args[0].Equals("purger-reservations-historique", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var count = await context.Database.ExecuteSqlRawAsync(@"
        DELETE FROM public.db_reservation r
        WHERE EXISTS (
            SELECT 1 FROM public.db_mission m
            WHERE m.dossier = r.dossier
              AND m.date_mission = r.date_course
              AND COALESCE(m.heure_debut, '00:00:00'::time) = COALESCE(r.heure_debut, '00:00:00'::time)
              AND COALESCE(TRIM(m.prise_en_charge), '') = COALESCE(TRIM(r.prise_en_charge), '')
        )");
    Console.WriteLine($"{count} réservations déjà présentes dans l'historique supprimées de la file.");
    return;
}

if (args.Length >= 1 && args[0].Equals("purge-reservations", StringComparison.OrdinalIgnoreCase))
{
    using var scope = app.Services.CreateScope();
    var context = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var count = await context.Database.ExecuteSqlRawAsync("DELETE FROM public.db_reservation");
    Console.WriteLine($"{count} réservations supprimées.");
    return;
}

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
}

var dossierWwwroot = Path.Combine(app.Environment.ContentRootPath, "wwwroot");
Directory.CreateDirectory(dossierWwwroot);
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(dossierWwwroot),
});

app.UseCors("FrontendReact");

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();
