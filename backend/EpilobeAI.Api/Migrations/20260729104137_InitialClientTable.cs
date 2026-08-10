using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    // Toutes les autres tables (db_chauffeur, db_courses, db_planif, ...) existent déjà
    // dans la base partagée avec EpitTrack — cette migration ne crée QUE la nouvelle
    // table db_client, générée initialement avec tout le schéma par erreur puis réduite
    // à la main pour ne pas retenter de créer des tables existantes.
    public partial class InitialClientTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.EnsureSchema(
                name: "public");

            migrationBuilder.CreateTable(
                name: "db_client",
                schema: "public",
                columns: table => new
                {
                    id_client = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    nom_client = table.Column<string>(type: "text", nullable: false),
                    type_compte = table.Column<string>(type: "text", nullable: false),
                    groupe = table.Column<string>(type: "text", nullable: false),
                    tel_fixe = table.Column<string>(type: "text", nullable: false),
                    email = table.Column<string>(type: "text", nullable: false),
                    exporte_comptabilite = table.Column<string>(type: "text", nullable: false),
                    partenaire = table.Column<string>(type: "text", nullable: false),
                    categorie = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_client", x => x.id_client);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_client",
                schema: "public");
        }
    }
}
