import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ModifierClientPopup from './ModifierClientPopup'
import { api } from '../api'

vi.mock('../api', () => ({ api: { updateClient: vi.fn() } }))

const CLIENT = {
  id_client: 7,
  nom_client: 'Academie de Versailles',
  fonction: '',
  email: '',
  tel_fixe: '',
  type_compte: '',
  categorie: '',
  groupe: '',
  partenaire: '',
  exporte_comptabilite: '',
}

describe('ModifierClientPopup', () => {
  beforeEach(() => vi.clearAllMocks())

  it('pre-remplit le formulaire avec les valeurs du client', () => {
    render(<ModifierClientPopup client={CLIENT} onFermer={() => {}} onModifie={() => {}} />)

    expect(screen.getByLabelText('Nom *')).toHaveValue('Academie de Versailles')
  })

  it('appelle updateClient avec id_client et onModifie avec le resultat local', async () => {
    const user = userEvent.setup()
    api.updateClient.mockResolvedValueOnce(undefined)
    const onModifie = vi.fn()
    render(<ModifierClientPopup client={CLIENT} onFermer={() => {}} onModifie={onModifie} />)

    await user.clear(screen.getByLabelText('Nom *'))
    await user.type(screen.getByLabelText('Nom *'), 'Academie de Versailles Modifiee')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(api.updateClient).toHaveBeenCalledWith(7, expect.objectContaining({ nom_client: 'Academie de Versailles Modifiee' }))
    expect(onModifie).toHaveBeenCalledWith(expect.objectContaining({ nom_client: 'Academie de Versailles Modifiee' }))
  })

  it("affiche l'erreur de l'API et n'appelle pas onModifie en cas d'echec", async () => {
    const user = userEvent.setup()
    api.updateClient.mockRejectedValueOnce(new Error('Erreur API (500)'))
    const onModifie = vi.fn()
    render(<ModifierClientPopup client={CLIENT} onFermer={() => {}} onModifie={onModifie} />)

    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(await screen.findByText('Erreur API (500)')).toBeInTheDocument()
    expect(onModifie).not.toHaveBeenCalled()
  })

  it('pre-remplit un nom vide quand le client n en a pas', () => {
    render(<ModifierClientPopup client={{ ...CLIENT, nom_client: '' }} onFermer={() => {}} onModifie={() => {}} />)

    expect(screen.getByLabelText('Nom *')).toHaveValue('')
  })

  it('ignore une soumission du formulaire sans nom', () => {
    render(<ModifierClientPopup client={{ ...CLIENT, nom_client: '' }} onFermer={() => {}} onModifie={() => {}} />)

    fireEvent.submit(document.querySelector('form'))

    expect(api.updateClient).not.toHaveBeenCalled()
  })

  it("ferme au clic sur l'overlay mais pas au clic dans le formulaire", async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    render(<ModifierClientPopup client={CLIENT} onFermer={onFermer} onModifie={() => {}} />)

    await user.click(screen.getByText('Modifier le client'))
    expect(onFermer).not.toHaveBeenCalled()

    fireEvent.mouseDown(document.querySelector('.modif-client-overlay'))
    expect(onFermer).toHaveBeenCalled()
  })
})
