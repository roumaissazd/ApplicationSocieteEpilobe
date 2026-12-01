using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddMissionColonnesDetaillees : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<TimeOnly>(
                name: "debut_service",
                schema: "public",
                table: "db_mission",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "fin_service",
                schema: "public",
                table: "db_mission",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<TimeOnly>(
                name: "heure_fin",
                schema: "public",
                table: "db_mission",
                type: "time without time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "itineraire",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "km_debut",
                schema: "public",
                table: "db_mission",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "km_fin",
                schema: "public",
                table: "db_mission",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "note_chauffeur",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "numero_mission",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "pax",
                schema: "public",
                table: "db_mission",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "type_service",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "type_vehicule",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "version",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "debut_service",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "fin_service",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "heure_fin",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "itineraire",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "km_debut",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "km_fin",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "note_chauffeur",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "numero_mission",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "pax",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "type_service",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "type_vehicule",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "version",
                schema: "public",
                table: "db_mission");
        }
    }
}
