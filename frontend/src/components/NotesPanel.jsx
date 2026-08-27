import { useEffect, useRef, useState } from 'react'
import { api, urlFichier } from '../api'
import { useAuth } from '../context/AuthContext'
import {
  IconCheck,
  IconDownload,
  IconEdit,
  IconFileText,
  IconMessageCircle,
  IconPaperclip,
  IconSend,
  IconTrash,
  IconX,
} from './Icons'
import './NotesPanel.css'

const INTERVALLE_RAFRAICHISSEMENT = 5000
const EXTENSIONS_AUTORISEES = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.csv', '.txt']
const TAILLE_MAX_FICHIER = 15 * 1024 * 1024

function formatHeure(iso) {
  const d = new Date(iso)
  const aujourdHui = new Date()
  const estAujourdHui = d.toDateString() === aujourdHui.toDateString()
  const heure = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  if (estAujourdHui) return heure
  return `${d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${heure}`
}

function formatTaille(octets) {
  if (!octets) return ''
  if (octets < 1024 * 1024) return `${Math.max(1, Math.round(octets / 1024))} Ko`
  return `${(octets / (1024 * 1024)).toFixed(1)} Mo`
}

function NotesPanel() {
  const { auth, isAdmin } = useAuth()
  const [notes, setNotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const listRef = useRef(null)
  const fileInputRef = useRef(null)
  const [idEnEdition, setIdEnEdition] = useState(null)
  const [contenuEdition, setContenuEdition] = useState('')
  const [enregistrementEdition, setEnregistrementEdition] = useState(false)

  function charger(scrollAuFond) {
    api
      .getNotes()
      .then((data) => {
        setNotes(data)
        if (scrollAuFond) {
          requestAnimationFrame(() => {
            if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
          })
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    charger(true)
    const timer = setInterval(() => charger(false), INTERVALLE_RAFRAICHISSEMENT)
    return () => clearInterval(timer)
  }, [])

  async function onEnvoyer(e) {
    e.preventDefault()
    const contenu = message.trim()
    if (!contenu || envoi) return

    setEnvoi(true)
    setError(null)
    try {
      await api.createNote(contenu)
      setMessage('')
      charger(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setEnvoi(false)
    }
  }

  async function onFichierChoisi(e) {
    const fichier = e.target.files?.[0]
    e.target.value = ''
    if (!fichier) return

    const extension = `.${fichier.name.split('.').pop()?.toLowerCase()}`
    if (!EXTENSIONS_AUTORISEES.includes(extension)) {
      setError('Formats acceptés : PDF, Word, Excel, PowerPoint, CSV, TXT.')
      return
    }
    if (fichier.size > TAILLE_MAX_FICHIER) {
      setError('Le fichier ne doit pas dépasser 15 Mo.')
      return
    }

    setEnvoi(true)
    setError(null)
    try {
      await api.createNoteAvecFichier(fichier, message.trim())
      setMessage('')
      charger(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setEnvoi(false)
    }
  }

  async function onSupprimer(id) {
    try {
      await api.deleteNote(id)
      setNotes((prev) => prev.filter((n) => n.idNote !== id))
    } catch (err) {
      setError(err.message)
    }
  }

  function onCommencerEdition(note) {
    setIdEnEdition(note.idNote)
    setContenuEdition(note.contenu)
    setError(null)
  }

  function onAnnulerEdition() {
    setIdEnEdition(null)
    setContenuEdition('')
  }

  async function onEnregistrerEdition(id, aUnFichier) {
    if (!contenuEdition.trim() && !aUnFichier) {
      setError('Le message ne peut pas être vide.')
      return
    }

    setEnregistrementEdition(true)
    setError(null)
    try {
      const noteMaj = await api.updateNote(id, contenuEdition.trim())
      setNotes((prev) => prev.map((n) => (n.idNote === id ? noteMaj : n)))
      setIdEnEdition(null)
      setContenuEdition('')
    } catch (err) {
      setError(err.message)
    } finally {
      setEnregistrementEdition(false)
    }
  }

  function onKeyDownEdition(e, id, aUnFichier) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onEnregistrerEdition(id, aUnFichier)
    } else if (e.key === 'Escape') {
      onAnnulerEdition()
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      onEnvoyer(e)
    }
  }

  return (
    <div className="card notes-card">
      <div className="card-header">
        <h3 className="card-title">
          <IconMessageCircle width={18} height={18} /> Notes internes
        </h3>
        <span className="notes-card-subtitle">Discussion Admin &amp; Planificateur</span>
      </div>
      <div className="card-body notes-card-body">
        {error && <div className="alert alert-danger">{error}</div>}

        <div className="notes-list" ref={listRef}>
          {loading ? (
            <div className="notes-empty">Chargement...</div>
          ) : notes.length === 0 ? (
            <div className="notes-empty">Aucun message pour l'instant. Lance la discussion !</div>
          ) : (
            notes.map((n) => {
              const estMoi = n.emailAuteur && n.emailAuteur === auth?.email
              const peutSupprimer = estMoi || isAdmin
              const enEdition = idEnEdition === n.idNote
              return (
                <div key={n.idNote} className={`note-item ${estMoi ? 'note-item-moi' : ''}`}>
                  <div className="note-bubble">
                    <div className="note-bubble-header">
                      <span className="note-auteur">{estMoi ? 'Toi' : n.nomAuteur}</span>
                      <span className="note-heure">
                        {formatHeure(n.dateCreation)}
                        {n.dateModification && <span className="note-modifie"> · modifié</span>}
                      </span>
                    </div>

                    {enEdition ? (
                      <div className="note-edit">
                        <textarea
                          className="note-edit-input"
                          value={contenuEdition}
                          onChange={(e) => setContenuEdition(e.target.value)}
                          onKeyDown={(e) => onKeyDownEdition(e, n.idNote, !!n.fichierUrl)}
                          maxLength={2000}
                          autoFocus
                        />
                        <div className="note-edit-actions">
                          <button
                            type="button"
                            className="note-edit-btn note-edit-btn-cancel"
                            onClick={onAnnulerEdition}
                            aria-label="Annuler"
                          >
                            <IconX width={14} height={14} />
                          </button>
                          <button
                            type="button"
                            className="note-edit-btn note-edit-btn-save"
                            onClick={() => onEnregistrerEdition(n.idNote, !!n.fichierUrl)}
                            disabled={enregistrementEdition}
                            aria-label="Enregistrer"
                          >
                            <IconCheck width={14} height={14} />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {n.contenu && <div className="note-contenu">{n.contenu}</div>}
                        {n.fichierUrl && (
                          <a
                            className="note-fichier"
                            href={urlFichier(n.fichierUrl)}
                            target="_blank"
                            rel="noreferrer"
                            download={n.fichierNom}
                          >
                            <IconFileText width={20} height={20} className="note-fichier-icon" />
                            <span className="note-fichier-infos">
                              <span className="note-fichier-nom">{n.fichierNom}</span>
                              <span className="note-fichier-taille">{formatTaille(n.fichierTaille)}</span>
                            </span>
                            <IconDownload width={15} height={15} className="note-fichier-download" />
                          </a>
                        )}
                      </>
                    )}

                    {!enEdition && (estMoi || peutSupprimer) && (
                      <div className="note-actions">
                        {estMoi && (
                          <button
                            type="button"
                            className="note-action-btn"
                            onClick={() => onCommencerEdition(n)}
                            aria-label="Modifier ce message"
                          >
                            <IconEdit width={13} height={13} />
                          </button>
                        )}
                        {peutSupprimer && (
                          <button
                            type="button"
                            className="note-action-btn"
                            onClick={() => onSupprimer(n.idNote)}
                            aria-label="Supprimer ce message"
                          >
                            <IconTrash width={13} height={13} />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>

        <form className="notes-form" onSubmit={onEnvoyer}>
          <input
            ref={fileInputRef}
            type="file"
            accept={EXTENSIONS_AUTORISEES.join(',')}
            hidden
            onChange={onFichierChoisi}
          />
          <button
            type="button"
            className="notes-attach"
            onClick={() => fileInputRef.current?.click()}
            disabled={envoi}
            aria-label="Joindre un fichier"
          >
            <IconPaperclip width={17} height={17} />
          </button>
          <textarea
            className="notes-input"
            placeholder="Écrire un message à l'équipe..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            maxLength={2000}
          />
          <button type="submit" className="btn btn-primary notes-send" disabled={!message.trim() || envoi}>
            <IconSend width={16} height={16} />
          </button>
        </form>
      </div>
    </div>
  )
}

export default NotesPanel
