import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { IconRobot, IconSend, IconTrash, IconX } from './Icons'
import './AssistantBubble.css'

function AssistantBubble() {
  const [ouvert, setOuvert] = useState(false)
  const [messages, setMessages] = useState([])
  const [chargement, setChargement] = useState(false)
  const [message, setMessage] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const dejaCharge = useRef(false)
  const listRef = useRef(null)

  useEffect(() => {
    if (!ouvert || dejaCharge.current) return
    dejaCharge.current = true
    setChargement(true)
    api
      .getAssistantConversation()
      .then(setMessages)
      .catch((err) => setErreur(err.message))
      .finally(() => setChargement(false))
  }, [ouvert])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, envoi])

  async function onEnvoyer(e) {
    e.preventDefault()
    const contenu = message.trim()
    if (!contenu || envoi) return

    // Affiche le message tout de suite (optimiste) plutôt que d'attendre la réponse de l'IA,
    // qui peut prendre plusieurs secondes — un id provisoire, remplacé par le vrai à la réponse.
    const idProvisoire = `provisoire-${Date.now()}`
    setErreur(null)
    setMessage('')
    setMessages((prev) => [...prev, { idMessage: idProvisoire, role: 'user', contenu }])
    setEnvoi(true)
    try {
      const { messageUtilisateur, messageAssistant } = await api.discuterAssistant(contenu)
      setMessages((prev) => [
        ...prev.filter((m) => m.idMessage !== idProvisoire),
        messageUtilisateur,
        messageAssistant,
      ])
    } catch (err) {
      // Le message est déjà enregistré côté serveur même si la réponse de l'IA échoue (voir
      // AssistantController) : on garde la bulle provisoire, on affiche juste l'erreur.
      setErreur(err.message)
    } finally {
      setEnvoi(false)
    }
  }

  async function onNouvelleConversation() {
    try {
      await api.effacerAssistantConversation()
      setMessages([])
      setErreur(null)
    } catch (err) {
      setErreur(err.message)
    }
  }

  async function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      await onEnvoyer(e)
    }
  }

  return (
    <>
      <button
        type="button"
        className="assistant-fab"
        onClick={() => setOuvert((v) => !v)}
        aria-label={ouvert ? "Fermer l'assistant IA" : "Ouvrir l'assistant IA"}
      >
        {ouvert ? <IconX width={22} height={22} /> : <IconRobot width={24} height={24} />}
      </button>

      {ouvert && (
        <div className="assistant-panel">
          <div className="assistant-panel-header">
            <span className="assistant-panel-title">
              <IconRobot width={16} height={16} /> Assistant IA
            </span>
            <button
              type="button"
              className="assistant-panel-clear"
              onClick={onNouvelleConversation}
              aria-label="Nouvelle conversation"
              title="Nouvelle conversation"
            >
              <IconTrash width={14} height={14} />
            </button>
          </div>

          <div className="assistant-panel-body" ref={listRef}>
            {chargement ? (
              <div className="assistant-panel-empty">Chargement...</div>
            ) : messages.length === 0 ? (
              <div className="assistant-panel-empty">
                Posez une question sur vos clients, chauffeurs ou réservations — je vérifie toujours la
                vraie donnée avant de répondre.
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.idMessage}
                  className={`assistant-bubble-item ${m.role === 'user' ? 'assistant-bubble-moi' : ''}`}
                >
                  <div className="assistant-bubble-contenu">{m.contenu}</div>
                </div>
              ))
            )}
            {envoi && (
              <div className="assistant-bubble-item assistant-bubble-attente">L'assistant réfléchit...</div>
            )}
          </div>

          {erreur && <div className="assistant-panel-erreur">{erreur}</div>}

          <form className="assistant-panel-form" onSubmit={onEnvoyer}>
            <textarea
              className="assistant-panel-input"
              placeholder="Posez une question..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              maxLength={2000}
            />
            <button type="submit" className="btn btn-primary assistant-panel-send" disabled={!message.trim() || envoi}>
              <IconSend width={16} height={16} />
            </button>
          </form>
        </div>
      )}
    </>
  )
}

export default AssistantBubble
