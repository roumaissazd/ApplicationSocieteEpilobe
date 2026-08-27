namespace EpilobeAI.Api.Models.Auth
{
    public record NoteDto(
        int IdNote,
        int? IdAuteur,
        string NomAuteur,
        string EmailAuteur,
        string Contenu,
        DateTime DateCreation,
        DateTime? DateModification,
        string? FichierUrl,
        string? FichierNom,
        long? FichierTaille);

    public record CreateNoteRequest(string Contenu);

    public record UpdateNoteRequest(string Contenu);
}
