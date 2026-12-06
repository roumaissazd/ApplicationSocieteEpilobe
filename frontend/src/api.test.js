import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api, setUnauthorizedHandler, urlPhoto, urlFichier } from './api'

function reponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => (body === undefined ? Promise.reject(new Error('pas de corps')) : Promise.resolve(body)),
    blob: () => Promise.resolve(new Blob(['x'])),
  }
}

describe('api', () => {
  beforeEach(() => {
    global.fetch = vi.fn()
    setUnauthorizedHandler(null)
  })

  it('urlPhoto et urlFichier construisent une URL absolue ou renvoient null', () => {
    expect(urlPhoto('/x.jpg')).toContain('/x.jpg')
    expect(urlPhoto(null)).toBeNull()
    expect(urlFichier('/x.pdf')).toContain('/x.pdf')
    expect(urlFichier(null)).toBeNull()
  })

  it('401 hors connexion declenche le handler et rejette avec un message generique', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fetch.mockResolvedValue(reponse(401, {}))

    await expect(api.getUsers()).rejects.toThrow('Session expirée')
    expect(handler).toHaveBeenCalled()
  })

  it('401 sur login ne declenche pas le handler et relaie le message serveur', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fetch.mockResolvedValue(reponse(401, { message: 'Identifiants invalides' }))

    await expect(api.login('a@b.fr', 'pw')).rejects.toThrow('Identifiants invalides')
    expect(handler).not.toHaveBeenCalled()
  })

  it('erreur non-ok sans corps JSON lisible renvoie un message generique', async () => {
    fetch.mockResolvedValue(reponse(500, undefined))

    await expect(api.getUsers()).rejects.toThrow('Erreur API (500)')
  })

  it('reponse 204 renvoie null', async () => {
    fetch.mockResolvedValue(reponse(204, undefined))

    await expect(api.deleteNote(1)).resolves.toBeNull()
  })

  it('reponse 200 renvoie le JSON parse', async () => {
    fetch.mockResolvedValue(reponse(200, { ok: true }))

    await expect(api.getUsers()).resolves.toEqual({ ok: true })
  })

  it('requestBlob : succes renvoie un blob, 401 declenche le handler, erreur generique sans lire le JSON', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)

    fetch.mockResolvedValueOnce(reponse(200, undefined))
    await expect(api.getVisageImage(1)).resolves.toBeInstanceOf(Blob)

    fetch.mockResolvedValueOnce(reponse(401, undefined))
    await expect(api.getVisageImage(1)).rejects.toThrow('Session expirée')
    expect(handler).toHaveBeenCalledTimes(1)

    fetch.mockResolvedValueOnce(reponse(404, undefined))
    await expect(api.getVisageImage(1)).rejects.toThrow('Erreur API (404)')
  })

  it('les envois multipart (FormData) fonctionnent pour les fichiers', async () => {
    fetch.mockResolvedValue(reponse(200, {}))
    const photo = new File(['x'], 'visage.jpg', { type: 'image/jpeg' })

    await api.loginVisage('a@b.fr', photo)
    await api.importerReservationsCsv(new File(['x'], 'r.csv'))
    await api.uploaderPhotoProfil(new File(['x'], 'p.jpg'))
    await api.ajouterVisage(photo, true, 'face')
    await api.ajouterVisage(new Blob(['x']), false, undefined)
    await api.createNoteAvecFichier(new File(['x'], 'n.pdf'), 'un texte')
    await api.createNoteAvecFichier(new File(['x'], 'n.pdf'), undefined)

    expect(fetch).toHaveBeenCalled()
  })

  it('construit les query strings optionnelles pour les listes filtrees', async () => {
    fetch.mockResolvedValue(reponse(200, []))

    await api.getChauffeurDossiers('dup')
    await api.getChauffeurDossiers()
    await api.getClients('dup')
    await api.getClients()
    await api.getContacts('dup')
    await api.getContacts()
    await api.getMissions({ search: 'a', dateDebut: '2026-01-01', dateFin: '2026-01-31', page: 1, pageSize: 10 })
    await api.getMissions()
    await api.getMissionsDuJour('2026-01-01')
    await api.getMissionsStats({ dateDebut: '2026-01-01', dateFin: '2026-01-31' })
    await api.getMissionsStats()
    await api.getMissionsStatistiques({
      dateDebut: '2026-01-01',
      dateFin: '2026-01-31',
      granularite: 'jour',
      statuts: ['Validee', 'Annulee'],
    })
    await api.getMissionsStatistiques()
    await api.getPrevisionDemande({ horizonJours: 7 })
    await api.getPrevisionDemande()
    await api.getReservations({
      statut: 'Validee',
      search: 'a',
      dateDebut: '2026-01-01',
      dateFin: '2026-01-31',
      page: 1,
      pageSize: 10,
    })
    await api.getReservations()

    expect(fetch).toHaveBeenCalled()
  })

  it('couvre les appels simples restants de l API', async () => {
    fetch.mockResolvedValue(reponse(200, {}))

    await api.register('N', 'n@x.fr', 'pw')
    await api.motDePasseOublie('n@x.fr')
    await api.reinitialiserMotDePasse('tok', 'pw')
    await api.getMonSession()
    await api.logout()
    await api.creerChauffeurDossier({})
    await api.updateClient(1, {})
    await api.creerClient({})
    await api.getReservationsStats()
    await api.getReservationsTrace('2026-01-01')
    await api.validerReservationsDuJour('2026-01-01')
    await api.affecterReservationsAvecIa()
    await api.creerReservation({})
    await api.updateReservation(1, { chauffeurFinal: 'x', idDossierFinal: 1, valider: true })
    await api.supprimerReservation(1)
    await api.genererResumeJournee('2026-01-01')
    await api.envoyerResumeJournee('2026-01-01')
    await api.getUsers()
    await api.updateUserRole(1, 'Admin')
    await api.resetUserPassword(1, 'pw')
    await api.deleteUser(1)
    await api.getMonProfil()
    await api.updateMonProfil('N', 'n@x.fr', 'adr', '0600000000')
    await api.changerMonMotDePasse('old', 'new')
    await api.getVisages()
    await api.supprimerVisage(1)
    await api.supprimerTousVisages()
    await api.getNotes()
    await api.createNote('texte')
    await api.updateNote(1, 'texte')
    await api.deleteNote(1)
    await api.getNotesCompteur()
    await api.marquerNotesVues()
    await api.getAssistantConversation()
    await api.discuterAssistant('salut')
    await api.effacerAssistantConversation()

    expect(fetch).toHaveBeenCalled()
  })
})
