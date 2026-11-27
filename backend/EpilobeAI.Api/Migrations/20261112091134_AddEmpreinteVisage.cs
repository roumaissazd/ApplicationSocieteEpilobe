using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddEmpreinteVisage : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<byte[]>(
                name: "empreinte",
                schema: "public",
                table: "db_utilisateur_visage",
                type: "bytea",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "modele_empreinte",
                schema: "public",
                table: "db_utilisateur_visage",
                type: "text",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "empreinte",
                schema: "public",
                table: "db_utilisateur_visage");

            migrationBuilder.DropColumn(
                name: "modele_empreinte",
                schema: "public",
                table: "db_utilisateur_visage");
        }
    }
}
