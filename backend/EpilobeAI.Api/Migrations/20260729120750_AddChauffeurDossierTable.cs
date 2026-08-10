using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace EpilobeAI.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddChauffeurDossierTable : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "db_chauffeur_dossier",
                schema: "public",
                columns: table => new
                {
                    id_dossier = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    source_id = table.Column<int>(type: "integer", nullable: false),
                    id_chauff = table.Column<int>(type: "integer", nullable: true),
                    partenaire = table.Column<string>(type: "text", nullable: false),
                    matricule = table.Column<string>(type: "text", nullable: false),
                    email = table.Column<string>(type: "text", nullable: false),
                    civilite = table.Column<string>(type: "text", nullable: false),
                    nom = table.Column<string>(type: "text", nullable: false),
                    prenom = table.Column<string>(type: "text", nullable: false),
                    adresse = table.Column<string>(type: "text", nullable: false),
                    code_postal = table.Column<string>(type: "text", nullable: false),
                    ville = table.Column<string>(type: "text", nullable: false),
                    telephone_fixe = table.Column<string>(type: "text", nullable: false),
                    telephone_mobile = table.Column<string>(type: "text", nullable: false),
                    telephone_mobile2 = table.Column<string>(type: "text", nullable: false),
                    date_naissance = table.Column<string>(type: "text", nullable: false),
                    cp_naissance = table.Column<string>(type: "text", nullable: false),
                    ville_naissance = table.Column<string>(type: "text", nullable: false),
                    pays_naissance = table.Column<string>(type: "text", nullable: false),
                    nationalite = table.Column<string>(type: "text", nullable: false),
                    photo = table.Column<string>(type: "text", nullable: false),
                    langue = table.Column<string>(type: "text", nullable: false),
                    num_secu_sociale = table.Column<string>(type: "text", nullable: false),
                    num_carte_verte = table.Column<string>(type: "text", nullable: false),
                    validite_carte_verte = table.Column<string>(type: "text", nullable: false),
                    derniere_visite_medicale = table.Column<string>(type: "text", nullable: false),
                    validite_visite_medicale = table.Column<string>(type: "text", nullable: false),
                    carte_sejour = table.Column<string>(type: "text", nullable: false),
                    validite_carte_sejour = table.Column<string>(type: "text", nullable: false),
                    num_permis = table.Column<string>(type: "text", nullable: false),
                    validite_permis = table.Column<string>(type: "text", nullable: false),
                    num_carte_identite = table.Column<string>(type: "text", nullable: false),
                    validite_carte_identite = table.Column<string>(type: "text", nullable: false),
                    num_carte_professionnelle = table.Column<string>(type: "text", nullable: false),
                    validite_carte_professionnelle = table.Column<string>(type: "text", nullable: false),
                    num_carte_qualification = table.Column<string>(type: "text", nullable: false),
                    validite_carte_qualification = table.Column<string>(type: "text", nullable: false),
                    num_chronotachygraphe = table.Column<string>(type: "text", nullable: false),
                    validite_chronotachygraphe = table.Column<string>(type: "text", nullable: false),
                    formation_secouriste = table.Column<string>(type: "text", nullable: false),
                    validite_formation_secouriste = table.Column<string>(type: "text", nullable: false),
                    num_carte_carburant = table.Column<string>(type: "text", nullable: false),
                    validite_carte_carburant = table.Column<string>(type: "text", nullable: false),
                    validite_carte_bancaire_pro = table.Column<string>(type: "text", nullable: false),
                    interne_societe = table.Column<string>(type: "text", nullable: false),
                    type_contrat = table.Column<string>(type: "text", nullable: false),
                    coefficient = table.Column<string>(type: "text", nullable: false),
                    date_debut_contrat = table.Column<string>(type: "text", nullable: false),
                    date_fin_contrat = table.Column<string>(type: "text", nullable: false),
                    date_embauche = table.Column<string>(type: "text", nullable: false),
                    saisie_le = table.Column<string>(type: "text", nullable: false),
                    commentaire = table.Column<string>(type: "text", nullable: false),
                    pieces_scannees = table.Column<string>(type: "text", nullable: false),
                    voiture = table.Column<string>(type: "text", nullable: false),
                    present_visualimo = table.Column<string>(type: "text", nullable: false),
                    langues_pratiquees = table.Column<string>(type: "text", nullable: false),
                    collaboration_en_cours = table.Column<string>(type: "text", nullable: false),
                    ordre_affichage = table.Column<string>(type: "text", nullable: false),
                    reference_waynium = table.Column<string>(type: "text", nullable: false),
                    pointage_sms = table.Column<string>(type: "text", nullable: false),
                    present_visualstaff = table.Column<string>(type: "text", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_db_chauffeur_dossier", x => x.id_dossier);
                    table.ForeignKey(
                        name: "FK_db_chauffeur_dossier_db_chauffeur_id_chauff",
                        column: x => x.id_chauff,
                        principalSchema: "public",
                        principalTable: "db_chauffeur",
                        principalColumn: "id_chauff",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_db_chauffeur_dossier_id_chauff",
                schema: "public",
                table: "db_chauffeur_dossier",
                column: "id_chauff");

            migrationBuilder.CreateIndex(
                name: "IX_db_chauffeur_dossier_source_id",
                schema: "public",
                table: "db_chauffeur_dossier",
                column: "source_id",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "db_chauffeur_dossier",
                schema: "public");
        }
    }
}
