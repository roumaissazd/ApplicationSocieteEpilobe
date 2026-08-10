const API_URL = 'http://localhost:5190'

let authToken = null
let onUnauthorized = null

export function setAuthToken(token) {
  authToken = token
}

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) }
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
}
