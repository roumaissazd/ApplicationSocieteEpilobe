import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PendingApprovalPage from './PendingApprovalPage'
import { useAuth } from '../../context/AuthContext'

vi.mock('../../context/AuthContext', () => ({ useAuth: vi.fn() }))

describe('PendingApprovalPage', () => {
  it("affiche le nom de l'utilisateur et appelle logout au clic sur OK", async () => {
    const user = userEvent.setup()
    const logout = vi.fn()
    useAuth.mockReturnValue({ auth: { nom: 'Alice' }, logout })

    render(<PendingApprovalPage />)
    expect(screen.getByText(/Alice/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'OK' }))

    expect(logout).toHaveBeenCalled()
  })
})
