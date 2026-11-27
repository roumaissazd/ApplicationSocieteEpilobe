using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddVisagesUtilisateur : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "db_utilisateur_visage",
                schema: "public",
                columns: table => new
                {
                    id_visage = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    id_utilisateur = table.Column<int>(type: "integer", nullable: false),
                    fichier = table.Column<string>(type: "text", nullable: false),
                    content_type = table.Column<string>(type: "text", nullable: false),
                    date_creation = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    date_consentement = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_utilisateur_visage", x => x.id_visage);
                    table.ForeignKey(
                        name: "FK_db_utilisateur_visage_db_utilisateur_id_utilisateur",
                        column: x => x.id_utilisateur,
                        principalSchema: "public",
                        principalTable: "db_utilisateur",
                        principalColumn: "id_utilisateur",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_db_utilisateur_visage_id_utilisateur",
                schema: "public",
                table: "db_utilisateur_visage",
                column: "id_utilisateur");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_utilisateur_visage",
                schema: "public");
        }
    }
}
