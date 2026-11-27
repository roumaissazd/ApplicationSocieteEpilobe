using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddReservationTypeVehiculeEtGeocodeCache : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<double>(
                name: "distance_km_precedente",
                schema: "public",
                table: "db_reservation",
                type: "double precision",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "type_vehicule",
                schema: "public",
                table: "db_reservation",
                type: "text",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "db_geocode_cache",
                schema: "public",
                columns: table => new
                {
                    adresse_normalisee = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    latitude = table.Column<double>(type: "double precision", nullable: true),
                    longitude = table.Column<double>(type: "double precision", nullable: true),
                    trouve = table.Column<bool>(type: "boolean", nullable: false),
                    date_maj = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_geocode_cache", x => x.adresse_normalisee);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_geocode_cache",
                schema: "public");

            migrationBuilder.DropColumn(
                name: "distance_km_precedente",
                schema: "public",
                table: "db_reservation");

            migrationBuilder.DropColumn(
                name: "type_vehicule",
                schema: "public",
                table: "db_reservation");
        }
    }
}
