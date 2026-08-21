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
builder.Services.AddScoped<IJwtTokenService, JwtTokenService>();
builder.Services.AddScoped<IEmailService, EmailService>();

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
    });

builder.Services.AddAuthorization();

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendReact", policy =>
    {
        policy.WithOrigins("http://localhost:5173")
              .AllowAnyHeader()
              .AllowAnyMethod();
    });
});

var app = builder.Build();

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
