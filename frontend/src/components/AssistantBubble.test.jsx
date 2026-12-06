import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AssistantBubble from './AssistantBubble'
import { api } from '../api'

vi.mock('../api', () => ({
  api: { getAssistantConversation: vi.fn(), discuterAssistant: vi.fn(), effacerAssistantConversation: vi.fn() },
}))

async function ouvrirPanneau(user, messages = []) {
  api.getAssistantConversation.mockResolvedValueOnce(messages)
  const utils = render(<AssistantBubble />)
  await user.click(screen.getByRole('button', { name: "Ouvrir l'assistant IA" }))
  await screen.findByText('Assistant IA')
  return utils
}

describe('AssistantBubble', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("ouvre le panneau et charge la conversation au premier clic", async () => {
    const user = userEvent.setup()
    api.getAssistantConversation.mockResolvedValueOnce([])
    render(<AssistantBubble />)

    await user.click(screen.getByRole('button', { name: "Ouvrir l'assistant IA" }))

    expect(await screen.findByText('Assistant IA')).toBeInTheDocument()
    expect(api.getAssistantConversation).toHaveBeenCalled()
  })

  it('affiche le message vide quand la conversation est vide', async () => {
    const user = userEvent.setup()
    await ouvrirPanneau(user, [])

    expect(screen.getByText(/Posez une question sur vos clients/)).toBeInTheDocument()
  })

  it('affiche une erreur si le chargement de la conversation echoue', async () => {
    const user = userEvent.setup()
    api.getAssistantConversation.mockRejectedValueOnce(new Error('conversation indisponible'))
    render(<AssistantBubble />)

    await user.click(screen.getByRole('button', { name: "Ouvrir l'assistant IA" }))

    expect(await screen.findByText('conversation indisponible')).toBeInTheDocument()
  })

  it('ferme le panneau au second clic sur le bouton flottant', async () => {
    const user = userEvent.setup()
    await ouvrirPanneau(user)

    await user.click(screen.getByRole('button', { name: "Fermer l'assistant IA" }))

    expect(screen.queryByText('Assistant IA')).not.toBeInTheDocument()
  })

  it('desactive l envoi quand le message est vide', async () => {
    const user = userEvent.setup()
    const { container } = await ouvrirPanneau(user)

    expect(container.querySelector('.assistant-panel-send')).toBeDisabled()

    await user.type(screen.getByPlaceholderText('Posez une question...'), 'Bonjour')
    expect(container.querySelector('.assistant-panel-send')).not.toBeDisabled()
  })

  it('envoie un message et affiche la reponse de l IA', async () => {
    const user = userEvent.setup()
    const { container } = await ouvrirPanneau(user)
    api.discuterAssistant.mockResolvedValueOnce({
      messageUtilisateur: { idMessage: 1, role: 'user', contenu: 'Bonjour' },
      messageAssistant: { idMessage: 2, role: 'assistant', contenu: 'Bonjour, comment puis-je aider ?' },
    })

    await user.type(screen.getByPlaceholderText('Posez une question...'), 'Bonjour')
    await user.click(container.querySelector('.assistant-panel-send'))

    expect(await screen.findByText('Bonjour, comment puis-je aider ?')).toBeInTheDocument()
    expect(api.discuterAssistant).toHaveBeenCalledWith('Bonjour')
  })

  it("n'envoie rien avec la touche Entree quand le message est vide", async () => {
    const user = userEvent.setup()
    await ouvrirPanneau(user)
    const zone = screen.getByPlaceholderText('Posez une question...')

    fireEvent.keyDown(zone, { key: 'Enter', shiftKey: false })

    expect(api.discuterAssistant).not.toHaveBeenCalled()
  })

  it('envoie avec la touche Entree mais pas avec Maj+Entree', async () => {
    const user = userEvent.setup()
    await ouvrirPanneau(user)
    api.discuterAssistant.mockResolvedValueOnce({
      messageUtilisateur: { idMessage: 1, role: 'user', contenu: 'Salut' },
      messageAssistant: { idMessage: 2, role: 'assistant', contenu: 'Salut !' },
    })
    const zone = screen.getByPlaceholderText('Posez une question...')
    await user.type(zone, 'Salut')

    fireEvent.keyDown(zone, { key: 'Enter', shiftKey: true })
    expect(api.discuterAssistant).not.toHaveBeenCalled()

    fireEvent.keyDown(zone, { key: 'Enter', shiftKey: false })

    expect(await screen.findByText('Salut !')).toBeInTheDocument()
  })

  it('affiche une erreur si l envoi echoue et garde le message provisoire', async () => {
    const user = userEvent.setup()
    const { container } = await ouvrirPanneau(user)
    api.discuterAssistant.mockRejectedValueOnce(new Error('envoi impossible'))

    await user.type(screen.getByPlaceholderText('Posez une question...'), 'Bonjour')
    await user.click(container.querySelector('.assistant-panel-send'))

    expect(await screen.findByText('envoi impossible')).toBeInTheDocument()
    expect(screen.getByText('Bonjour')).toBeInTheDocument()
  })

  it('efface la conversation', async () => {
    const user = userEvent.setup()
    await ouvrirPanneau(user, [{ idMessage: 1, role: 'user', contenu: 'Vieux message' }])
    await screen.findByText('Vieux message')
    api.effacerAssistantConversation.mockResolvedValueOnce({})

    await user.click(screen.getByRole('button', { name: 'Nouvelle conversation' }))

    expect(await screen.findByText(/Posez une question sur vos clients/)).toBeInTheDocument()
  })

  it('affiche une erreur si l effacement de la conversation echoue', async () => {
    const user = userEvent.setup()
    await ouvrirPanneau(user)
    api.effacerAssistantConversation.mockRejectedValueOnce(new Error('effacement impossible'))

    await user.click(screen.getByRole('button', { name: 'Nouvelle conversation' }))

    expect(await screen.findByText('effacement impossible')).toBeInTheDocument()
  })
})
