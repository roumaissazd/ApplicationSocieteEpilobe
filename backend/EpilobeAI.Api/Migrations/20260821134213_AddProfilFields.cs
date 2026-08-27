using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddProfilFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "adresse",
                schema: "public",
                table: "db_utilisateur",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "photo_url",
                schema: "public",
                table: "db_utilisateur",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "telephone",
                schema: "public",
                table: "db_utilisateur",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "adresse",
                schema: "public",
                table: "db_utilisateur");

            migrationBuilder.DropColumn(
                name: "photo_url",
                schema: "public",
                table: "db_utilisateur");

            migrationBuilder.DropColumn(
                name: "telephone",
                schema: "public",
                table: "db_utilisateur");
        }
    }
}
