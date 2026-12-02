import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AssistantBubble from './AssistantBubble'
import { api } from '../api'

vi.mock('../api', () => ({ api: { getAssistantConversation: vi.fn() } }))

describe('AssistantBubble', () => {
  it("ouvre le panneau et charge la conversation au premier clic", async () => {
    const user = userEvent.setup()
    api.getAssistantConversation.mockResolvedValueOnce([])
    render(<AssistantBubble />)

    await user.click(screen.getByRole('button', { name: "Ouvrir l'assistant IA" }))

    expect(await screen.findByText('Assistant IA')).toBeInTheDocument()
    expect(api.getAssistantConversation).toHaveBeenCalled()
  })
})
