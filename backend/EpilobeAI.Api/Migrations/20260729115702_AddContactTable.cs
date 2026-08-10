using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddContactTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "db_contact",
                schema: "public",
                columns: table => new
                {
                    id_contact = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    source_id = table.Column<int>(type: "integer", nullable: false),
                    nom_client = table.Column<string>(type: "text", nullable: false),
                    id_client = table.Column<int>(type: "integer", nullable: true),
                    civilite = table.Column<string>(type: "text", nullable: false),
                    langue = table.Column<string>(type: "text", nullable: false),
                    nom = table.Column<string>(type: "text", nullable: false),
                    prenom = table.Column<string>(type: "text", nullable: false),
                    fonction = table.Column<string>(type: "text", nullable: false),
                    email = table.Column<string>(type: "text", nullable: false),
                    telephone = table.Column<string>(type: "text", nullable: false),
                    mobile = table.Column<string>(type: "text", nullable: false),
                    fax = table.Column<string>(type: "text", nullable: false),
                    newsletter = table.Column<string>(type: "text", nullable: false),
                    commentaire = table.Column<string>(type: "text", nullable: false),
                    droit_tarif = table.Column<string>(type: "text", nullable: false),
                    droit_validation = table.Column<string>(type: "text", nullable: false),
                    droit_commandes = table.Column<string>(type: "text", nullable: false),
                    present_facture = table.Column<string>(type: "text", nullable: false),
                    lien_token = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_contact", x => x.id_contact);
                    table.ForeignKey(
                        name: "FK_db_contact_db_client_id_client",
                        column: x => x.id_client,
                        principalSchema: "public",
                        principalTable: "db_client",
                        principalColumn: "id_client",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_db_contact_id_client",
                schema: "public",
                table: "db_contact",
                column: "id_client");

            migrationBuilder.CreateIndex(
                name: "IX_db_contact_source_id",
                schema: "public",
                table: "db_contact",
                column: "source_id",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_contact",
                schema: "public");
        }
    }
}
