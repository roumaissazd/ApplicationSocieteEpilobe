using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddReservationTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "db_reservation",
                schema: "public",
                columns: table => new
                {
                    id_reservation = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    dossier = table.Column<string>(type: "text", nullable: false),
                    nom_client = table.Column<string>(type: "text", nullable: false),
                    passagers = table.Column<string>(type: "text", nullable: false),
                    date_course = table.Column<DateOnly>(type: "date", nullable: false),
                    heure_debut = table.Column<TimeOnly>(type: "time without time zone", nullable: true),
                    prise_en_charge = table.Column<string>(type: "text", nullable: true),
                    destination = table.Column<string>(type: "text", nullable: true),
                    statut = table.Column<string>(type: "text", nullable: false),
                    chauffeur_propose = table.Column<string>(type: "text", nullable: true),
                    id_dossier_propose = table.Column<int>(type: "integer", nullable: true),
                    nombre_courses_historique = table.Column<int>(type: "integer", nullable: true),
                    raison_ia = table.Column<string>(type: "text", nullable: true),
                    favoris_historique = table.Column<string>(type: "text", nullable: true),
                    chauffeur_final = table.Column<string>(type: "text", nullable: true),
                    id_dossier_final = table.Column<int>(type: "integer", nullable: true),
                    date_import = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_reservation", x => x.id_reservation);
                    table.ForeignKey(
                        name: "FK_db_reservation_db_chauffeur_dossier_id_dossier_final",
                        column: x => x.id_dossier_final,
                        principalSchema: "public",
                        principalTable: "db_chauffeur_dossier",
                        principalColumn: "id_dossier",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_db_reservation_db_chauffeur_dossier_id_dossier_propose",
                        column: x => x.id_dossier_propose,
                        principalSchema: "public",
                        principalTable: "db_chauffeur_dossier",
                        principalColumn: "id_dossier",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_db_reservation_id_dossier_final",
                schema: "public",
                table: "db_reservation",
                column: "id_dossier_final");

            migrationBuilder.CreateIndex(
                name: "IX_db_reservation_id_dossier_propose",
                schema: "public",
                table: "db_reservation",
                column: "id_dossier_propose");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_reservation",
                schema: "public");
        }
    }
}
