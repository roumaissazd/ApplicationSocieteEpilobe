using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddMissionChauffeur : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "nom_chauffeur",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "partenaire",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "prenom_chauffeur",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "voiture",
                schema: "public",
                table: "db_mission",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "nom_chauffeur",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "partenaire",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "prenom_chauffeur",
                schema: "public",
                table: "db_mission");

            migrationBuilder.DropColumn(
                name: "voiture",
                schema: "public",
                table: "db_mission");
        }
    }
}
