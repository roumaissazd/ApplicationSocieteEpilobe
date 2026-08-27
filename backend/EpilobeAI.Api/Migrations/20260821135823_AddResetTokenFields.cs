using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddResetTokenFields : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "reset_token",
                schema: "public",
                table: "db_utilisateur",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "reset_token_expiration",
                schema: "public",
                table: "db_utilisateur",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "reset_token",
                schema: "public",
                table: "db_utilisateur");

            migrationBuilder.DropColumn(
                name: "reset_token_expiration",
                schema: "public",
                table: "db_utilisateur");
        }
    }
}
