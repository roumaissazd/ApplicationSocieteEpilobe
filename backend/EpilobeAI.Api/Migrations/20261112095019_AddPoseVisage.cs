using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddPoseVisage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<float>(
                name: "pitch",
                schema: "public",
                table: "db_utilisateur_visage",
                type: "real",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "pose",
                schema: "public",
                table: "db_utilisateur_visage",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<float>(
                name: "yaw",
                schema: "public",
                table: "db_utilisateur_visage",
                type: "real",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "pitch",
                schema: "public",
                table: "db_utilisateur_visage");

            migrationBuilder.DropColumn(
                name: "pose",
                schema: "public",
                table: "db_utilisateur_visage");

            migrationBuilder.DropColumn(
                name: "yaw",
                schema: "public",
                table: "db_utilisateur_visage");
        }
    }
}
