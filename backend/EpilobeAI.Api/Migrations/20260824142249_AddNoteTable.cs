using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddNoteTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "db_note",
                schema: "public",
                columns: table => new
                {
                    id_note = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    id_auteur = table.Column<int>(type: "integer", nullable: true),
                    nom_auteur = table.Column<string>(type: "text", nullable: false),
                    email_auteur = table.Column<string>(type: "text", nullable: false),
                    contenu = table.Column<string>(type: "text", nullable: false),
                    date_creation = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_note", x => x.id_note);
                    table.ForeignKey(
                        name: "FK_db_note_db_utilisateur_id_auteur",
                        column: x => x.id_auteur,
                        principalSchema: "public",
                        principalTable: "db_utilisateur",
                        principalColumn: "id_utilisateur",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_db_note_id_auteur",
                schema: "public",
                table: "db_note",
                column: "id_auteur");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_note",
                schema: "public");
        }
    }
}
