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

  if (res.status === 401) {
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
    request('/api/Auth/login', { method: 'POST', body: JSON.stringify({ email, motDePasse }) }),

  getPlanifs: () => request('/api/Planifs'),
  getPlanif: (id) => request(`/api/Planifs/${id}`),
  validerPlanif: (planif) =>
    request(`/api/Planifs/${planif.id_planif}`, {
      method: 'PUT',
      body: JSON.stringify({ ...planif, statut: 'validé' }),
    }),
  annulerValidationPlanif: (planif) =>
    request(`/api/Planifs/${planif.id_planif}`, {
      method: 'PUT',
      body: JSON.stringify({ ...planif, statut: 'en attente' }),
    }),

  getPlanifications: (idPlanif) => request(`/api/Planifications?id_planif=${idPlanif}`),
  affecterChauffeur: (idPlanification, idChauffeur) =>
    request(`/api/Planifications/${idPlanification}/affecter/${idChauffeur}`, { method: 'POST' }),
  desaffecterChauffeur: (idPlanification) =>
    request(`/api/Planifications/${idPlanification}/desaffecter`, { method: 'POST' }),

  getChauffeurs: () => request('/api/Chauffeurs'),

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
}
