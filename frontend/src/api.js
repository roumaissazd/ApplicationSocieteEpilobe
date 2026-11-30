const API_URL = 'https://localhost:7194'

function lireTokenInitial() {
  try {
    const raw = localStorage.getItem('epilobeai_auth')
    return raw ? JSON.parse(raw)?.token ?? null : null
  } catch {
    return null
  }
}

// Initialisé de façon synchrone (pas dans un useEffect) pour que le token soit déjà
// attaché aux requêtes dès le tout premier rendu, avant que les pages ne lancent leurs
// appels API — sinon ces appels partent sans token, reçoivent un 401, et déclenchent
// une déconnexion automatique juste après une actualisation de page.
let authToken = lireTokenInitial()
let onUnauthorized = null

export function setAuthToken(token) {
  authToken = token
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler
}

export function urlPhoto(photoUrl) {
  return photoUrl ? `${API_URL}${photoUrl}` : null
}

export function urlFichier(fichierUrl) {
  return fichierUrl ? `${API_URL}${fichierUrl}` : null
}

async function request(path, options = {}) {
  const headers = { ...(options.headers || {}) }
  if (!options.isFormData) {
    headers['Content-Type'] = 'application/json'
  }
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`
  }

  const res = await fetch(`${API_URL}${path}`, { ...options, headers })

  // Un 401 signifie « session expirée »… sauf sur les écrans de connexion, où c'est « identifiants refusés » :
  // le message du serveur doit alors s'afficher tel quel.
  if (res.status === 401 && !options.sansSessionExpiree) {
    onUnauthorized?.()
    throw new Error('Session expirée, merci de vous reconnecter.')
  }

  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.message || `Erreur API (${res.status}) sur ${path}`)
  }

  if (res.status === 204) return null
  return res.json()
}

// Récupère un fichier protégé (ex. photo de visage) avec le jeton, pour l'afficher via une URL d'objet :
// un <img src> direct ne peut pas envoyer l'en-tête Authorization.
async function requestBlob(path) {
  const res = await fetch(`${API_URL}${path}`, {
    headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
  })
  if (res.status === 401) {
    onUnauthorized?.()
    throw new Error('Session expirée, merci de vous reconnecter.')
  }
  if (!res.ok) throw new Error(`Erreur API (${res.status}) sur ${path}`)
  return res.blob()
}

export const api = {
  register: (nom, email, motDePasse) =>
    request('/api/Auth/register', { method: 'POST', body: JSON.stringify({ nom, email, motDePasse }) }),
  motDePasseOublie: (email) =>
    request('/api/Auth/mot-de-passe-oublie', { method: 'POST', body: JSON.stringify({ email }) }),
  reinitialiserMotDePasse: (token, nouveauMotDePasse) =>
    request('/api/Auth/reinitialiser-mot-de-passe', {
      method: 'POST',
      body: JSON.stringify({ token, nouveauMotDePasse }),
    }),
  login: (email, motDePasse) =>
    request('/api/Auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, motDePasse }),
      sansSessionExpiree: true,
    }),
  // Connexion par le visage : email + photo capturée (vérification 1:1 par l'IA).
  loginVisage: (email, photo) => {
    const formData = new FormData()
    formData.append('email', email)
    formData.append('image', photo, photo.name || 'visage.jpg')
    return request('/api/Auth/login-visage', {
      method: 'POST',
      body: formData,
      isFormData: true,
      sansSessionExpiree: true,
    })
  },


  getChauffeurDossiers: (search) =>
    request(`/api/ChauffeurDossiers${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  getCourses: (search) => request(`/api/Courses${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  getClients: (search) => request(`/api/Clients${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  getContacts: (search) => request(`/api/Contacts${search ? `?search=${encodeURIComponent(search)}` : ''}`),

  getHistorique: ({ search, dateDebut, dateFin } = {}) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (dateDebut) params.set('dateDebut', dateDebut)
    if (dateFin) params.set('dateFin', dateFin)
    const qs = params.toString()
    return request(`/api/CoursesHistorique${qs ? `?${qs}` : ''}`)
  },

  getMissions: ({ search, dateDebut, dateFin, page, pageSize } = {}) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (dateDebut) params.set('dateDebut', dateDebut)
    if (dateFin) params.set('dateFin', dateFin)
    if (page) params.set('page', page)
    if (pageSize) params.set('pageSize', pageSize)
    const qs = params.toString()
    return request(`/api/Missions${qs ? `?${qs}` : ''}`)
  },
  importerMissionsCsv: (fichier) => {
    const formData = new FormData()
    formData.append('fichier', fichier)
    return request('/api/Missions/import', { method: 'POST', body: formData, isFormData: true })
  },
  getMissionsDuJour: (date) => request(`/api/Missions/jour?date=${date}`),
  getMissionsStats: ({ dateDebut, dateFin } = {}) => {
    const params = new URLSearchParams()
    if (dateDebut) params.set('dateDebut', dateDebut)
    if (dateFin) params.set('dateFin', dateFin)
    const qs = params.toString()
    return request(`/api/Missions/stats${qs ? `?${qs}` : ''}`)
  },
  getMissionsStatistiques: ({ dateDebut, dateFin, granularite, statuts } = {}) => {
    const params = new URLSearchParams()
    if (dateDebut) params.set('dateDebut', dateDebut)
    if (dateFin) params.set('dateFin', dateFin)
    if (granularite) params.set('granularite', granularite)
    for (const statut of statuts ?? []) params.append('statuts', statut)
    const qs = params.toString()
    return request(`/api/Missions/statistiques${qs ? `?${qs}` : ''}`)
  },
  getPrevisionDemande: ({ horizonJours } = {}) => {
    const params = new URLSearchParams()
    if (horizonJours) params.set('horizonJours', horizonJours)
    const qs = params.toString()
    return request(`/api/Missions/prevision${qs ? `?${qs}` : ''}`)
  },

  getReservations: ({ statut, search, dateDebut, dateFin, page, pageSize } = {}) => {
    const params = new URLSearchParams()
    if (statut) params.set('statut', statut)
    if (search) params.set('search', search)
    if (dateDebut) params.set('dateDebut', dateDebut)
    if (dateFin) params.set('dateFin', dateFin)
    if (page) params.set('page', page)
    if (pageSize) params.set('pageSize', pageSize)
    const qs = params.toString()
    return request(`/api/Reservations${qs ? `?${qs}` : ''}`)
  },
  getReservationsStats: () => request('/api/Reservations/stats'),
  getReservationsTrace: (date) => request(`/api/Reservations/trace?date=${date}`),
  validerReservationsDuJour: (date) => request(`/api/Reservations/valider-jour?date=${date}`, { method: 'POST' }),
  importerReservationsCsv: (fichier) => {
    const formData = new FormData()
    formData.append('fichier', fichier)
    return request('/api/Reservations/import', { method: 'POST', body: formData, isFormData: true })
  },
  affecterReservationsAvecIa: () => request('/api/Reservations/affecter-ia', { method: 'POST' }),
  updateReservation: (id, { chauffeurFinal, idDossierFinal, valider }) =>
    request(`/api/Reservations/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ chauffeurFinal, idDossierFinal, valider }),
    }),
  supprimerReservation: (id) => request(`/api/Reservations/${id}`, { method: 'DELETE' }),

  getUsers: () => request('/api/Users'),
  updateUserRole: (id, role) => request(`/api/Users/${id}/role`, { method: 'PUT', body: JSON.stringify({ role }) }),
  resetUserPassword: (id, nouveauMotDePasse) =>
    request(`/api/Users/${id}/reset-password`, { method: 'PUT', body: JSON.stringify({ nouveauMotDePasse }) }),
  deleteUser: (id) => request(`/api/Users/${id}`, { method: 'DELETE' }),

  getMonProfil: () => request('/api/Profil'),
  updateMonProfil: (nom, email, adresse, telephone) =>
    request('/api/Profil', { method: 'PUT', body: JSON.stringify({ nom, email, adresse, telephone }) }),
  changerMonMotDePasse: (motDePasseActuel, nouveauMotDePasse) =>
    request('/api/Profil/mot-de-passe', {
      method: 'PUT',
      body: JSON.stringify({ motDePasseActuel, nouveauMotDePasse }),
    }),
  uploaderPhotoProfil: (fichier) => {
    const formData = new FormData()
    formData.append('photo', fichier)
    return request('/api/Profil/photo', { method: 'POST', body: formData, isFormData: true })
  },

  getVisages: () => request('/api/Profil/visages'),
  // `etape` (face, gauche, droite, haut, bas) : enregistrement guidé, l'IA vérifie la pose de la tête.
  ajouterVisage: (photo, consentement, etape) => {
    const formData = new FormData()
    formData.append('photo', photo, photo.name || 'visage.jpg')
    formData.append('consentement', consentement ? 'true' : 'false')
    if (etape) formData.append('etape', etape)
    return request('/api/Profil/visages', { method: 'POST', body: formData, isFormData: true })
  },
  getVisageImage: (id) => requestBlob(`/api/Profil/visages/${id}/image`),
  supprimerVisage: (id) => request(`/api/Profil/visages/${id}`, { method: 'DELETE' }),
  supprimerTousVisages: () => request('/api/Profil/visages', { method: 'DELETE' }),

  getNotes: () => request('/api/Notes'),
  createNote: (contenu) => request('/api/Notes', { method: 'POST', body: JSON.stringify({ contenu }) }),
  createNoteAvecFichier: (fichier, contenu) => {
    const formData = new FormData()
    formData.append('fichier', fichier)
    if (contenu) formData.append('contenu', contenu)
    return request('/api/Notes/fichier', { method: 'POST', body: formData, isFormData: true })
  },
  updateNote: (id, contenu) => request(`/api/Notes/${id}`, { method: 'PUT', body: JSON.stringify({ contenu }) }),
  deleteNote: (id) => request(`/api/Notes/${id}`, { method: 'DELETE' }),
  getNotesCompteur: () => request('/api/Notes/compteur'),
  marquerNotesVues: () => request('/api/Notes/vu', { method: 'POST' }),

  getAssistantConversation: () => request('/api/Assistant/conversation'),
  discuterAssistant: (message) =>
    request('/api/Assistant/discuter', { method: 'POST', body: JSON.stringify({ message }) }),
  effacerAssistantConversation: () => request('/api/Assistant/conversation', { method: 'DELETE' }),
}
