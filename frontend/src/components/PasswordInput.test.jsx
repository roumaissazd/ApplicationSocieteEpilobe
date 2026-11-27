import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PasswordInput from './PasswordInput'

describe('PasswordInput', () => {
  it("masque le mot de passe par defaut et l'affiche au clic sur le bouton oeil", async () => {
    const user = userEvent.setup()
    render(<PasswordInput id="mdp" value="secret123" onChange={() => {}} />)

    const boutonOeil = screen.getByLabelText('Afficher le mot de passe')
    const champ = document.getElementById('mdp')
    expect(champ).toHaveAttribute('type', 'password')

    await user.click(boutonOeil)

    expect(champ).toHaveAttribute('type', 'text')
    expect(screen.getByLabelText('Masquer le mot de passe')).toBeInTheDocument()
  })
})
