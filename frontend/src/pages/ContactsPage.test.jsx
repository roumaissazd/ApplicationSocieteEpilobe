import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ContactsPage from './ContactsPage'
import { api } from '../api'
import { SearchProvider } from '../context/SearchContext'

vi.mock('../api', () => ({ api: { getContacts: vi.fn() } }))

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

function contact(overrides = {}) {
  return {
    id_contact: 1,
    civilite: 'M.',
    prenom: 'Jean',
    nom: 'Dupont',
    nom_client: 'ACME',
    fonction: 'Directeur',
    email: 'jean@acme.fr',
    telephone: '0100000000',
    mobile: null,
    fax: null,
    langue: 'Français',
    newsletter: 'Oui',
    droit_commandes: 'Oui',
    droit_tarif: 'Non',
    droit_validation: 'Non',
    present_facture: 'Non',
    commentaire: null,
    ...overrides,
  }
}

function afficher() {
  return render(
    <SearchProvider>
      <ContactsPage />
    </SearchProvider>,
  )
}

describe('ContactsPage', () => {
  beforeEach(() => {
    window.ResizeObserver = FakeResizeObserver
    localStorage.clear()
    api.getContacts.mockReset()
  })

  it('affiche un message quand il n y a aucun contact', async () => {
    api.getContacts.mockResolvedValueOnce([])

    afficher()

    expect(await screen.findByText('Aucun contact trouvé.')).toBeInTheDocument()
  })

  it('affiche les contacts avec les colonnes par defaut', async () => {
    api.getContacts.mockResolvedValueOnce([contact()])

    afficher()

    expect(await screen.findByText('jean@acme.fr')).toBeInTheDocument()
    expect(screen.getByText('ACME')).toBeInTheDocument()
    expect(screen.getByText('M. Jean Dupont')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Langue' })).not.toBeInTheDocument()
  })

  it('affiche une erreur si le chargement echoue', async () => {
    api.getContacts.mockRejectedValueOnce(new Error('reseau indisponible'))

    afficher()

    expect(await screen.findByText('reseau indisponible')).toBeInTheDocument()
  })

  it('filtre les contacts puis reinitialise les filtres', async () => {
    const user = userEvent.setup()
    api.getContacts.mockResolvedValueOnce([contact()])
    afficher()
    await screen.findByText('jean@acme.fr')

    await user.selectOptions(screen.getByLabelText('Civilité'), 'M.')
    expect(screen.getByText('jean@acme.fr')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Réinitialiser/ }))
    expect(screen.getByLabelText('Civilité')).toHaveValue('')
  })

  it('affiche un message si aucun contact ne correspond aux filtres combines', async () => {
    const user = userEvent.setup()
    api.getContacts.mockResolvedValueOnce([
      contact({ id_contact: 1, civilite: 'M.', langue: 'Français' }),
      contact({ id_contact: 2, civilite: 'Mme', langue: 'Anglais', email: 'autre@acme.fr' }),
    ])
    afficher()
    await screen.findByText('jean@acme.fr')

    await user.selectOptions(screen.getByLabelText('Civilité'), 'M.')
    await user.selectOptions(screen.getByLabelText('Langue'), 'Anglais')

    expect(await screen.findByText('Aucun contact ne correspond à ces filtres.')).toBeInTheDocument()
  })

  it('ajoute une colonne masquee par defaut via le selecteur de colonnes', async () => {
    const user = userEvent.setup()
    api.getContacts.mockResolvedValueOnce([contact()])
    afficher()
    await screen.findByText('jean@acme.fr')

    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(within(screen.getByRole('menu')).getByLabelText('Langue'))

    expect(screen.getByRole('columnheader', { name: 'Langue' })).toBeInTheDocument()
  })
})
