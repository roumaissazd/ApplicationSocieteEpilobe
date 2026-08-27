using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddNoteFichier : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "fichier_nom",
                schema: "public",
                table: "db_note",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<long>(
                name: "fichier_taille",
                schema: "public",
                table: "db_note",
                type: "bigint",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "fichier_url",
                schema: "public",
                table: "db_note",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "fichier_nom",
                schema: "public",
                table: "db_note");

            migrationBuilder.DropColumn(
                name: "fichier_taille",
                schema: "public",
                table: "db_note");

            migrationBuilder.DropColumn(
                name: "fichier_url",
                schema: "public",
                table: "db_note");
        }
    }
}
