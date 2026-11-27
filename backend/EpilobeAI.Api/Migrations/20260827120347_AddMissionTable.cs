using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddMissionTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "db_mission",
                schema: "public",
                columns: table => new
                {
                    id_mission = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    source_id = table.Column<string>(type: "text", nullable: false),
                    statut = table.Column<string>(type: "text", nullable: false),
                    nom_client = table.Column<string>(type: "text", nullable: false),
                    date_mission = table.Column<DateOnly>(type: "date", nullable: false),
                    passagers = table.Column<string>(type: "text", nullable: false),
                    heure_debut = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    prise_en_charge = table.Column<string>(type: "text", nullable: true),
                    destination = table.Column<string>(type: "text", nullable: true),
                    prix_vente_ttc = table.Column<decimal>(type: "numeric", nullable: true),
                    prix_vente_ht = table.Column<decimal>(type: "numeric", nullable: true),
                    libelle = table.Column<string>(type: "text", nullable: true),
                    dossier = table.Column<string>(type: "text", nullable: false),
                    facture_numero = table.Column<string>(type: "text", nullable: true),
                    reference_client_dossier = table.Column<string>(type: "text", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_mission", x => x.id_mission);
                });

            migrationBuilder.CreateIndex(
                name: "IX_db_mission_source_id",
                schema: "public",
                table: "db_mission",
                column: "source_id",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_mission",
                schema: "public");
        }
    }
}
