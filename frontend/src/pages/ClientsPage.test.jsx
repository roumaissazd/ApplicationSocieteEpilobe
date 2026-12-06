import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ClientsPage from './ClientsPage'
import { api } from '../api'
import { SearchProvider } from '../context/SearchContext'

vi.mock('../api', () => ({ api: { getClients: vi.fn() } }))
vi.mock('../components/ModifierClientPopup', () => ({
  default: ({ client, onFermer, onModifie }) => (
    <div>
      <div>modif-popup:{client.nom_client}</div>
      <button onClick={() => onModifie({ ...client, nom_client: 'Modifié' })}>confirmer-modif</button>
      <button onClick={onFermer}>fermer-modif</button>
    </div>
  ),
}))
vi.mock('../components/AjouterClientPopup', () => ({
  default: ({ onFermer, onCree }) => (
    <div>
      <div>ajout-popup</div>
      <button onClick={() => onCree({ id_client: 99, nom_client: 'Nouveau Client', type_compte: 'Ponctuel' })}>
        confirmer-ajout
      </button>
      <button onClick={onFermer}>fermer-ajout</button>
    </div>
  ),
}))

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

function client(overrides = {}) {
  return {
    id_client: 1,
    nom_client: 'ACME',
    fonction: null,
    email: 'contact@acme.fr',
    type_compte: 'En compte',
    categorie: 'Entreprise',
    groupe: null,
    tel_fixe: '0100000000',
    partenaire: null,
    exporte_comptabilite: 'Non',
    ...overrides,
  }
}

function afficher() {
  return render(
    <SearchProvider>
      <ClientsPage />
    </SearchProvider>,
  )
}

describe('ClientsPage', () => {
  beforeEach(() => {
    window.ResizeObserver = FakeResizeObserver
    localStorage.clear()
    api.getClients.mockReset()
  })

  it('affiche un message quand il n y a aucun client', async () => {
    api.getClients.mockResolvedValueOnce([])

    afficher()

    expect(await screen.findByText('Aucun client trouvé.')).toBeInTheDocument()
  })

  it('affiche les clients avec les colonnes par defaut', async () => {
    api.getClients.mockResolvedValueOnce([client()])

    afficher()

    expect(await screen.findByText('ACME')).toBeInTheDocument()
    expect(within(screen.getByRole('table')).getByText('En compte')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Exporté en comptabilité' })).not.toBeInTheDocument()
  })

  it('affiche une erreur si le chargement echoue', async () => {
    api.getClients.mockRejectedValueOnce(new Error('reseau indisponible'))

    afficher()

    expect(await screen.findByText('reseau indisponible')).toBeInTheDocument()
  })

  it('filtre les clients et signale l absence de resultat sur filtres combines', async () => {
    const user = userEvent.setup()
    api.getClients.mockResolvedValueOnce([
      client({ id_client: 1, type_compte: 'En compte', categorie: 'Entreprise' }),
      client({ id_client: 2, type_compte: 'Ponctuel', categorie: 'Particulier', nom_client: 'Autre' }),
    ])
    afficher()
    await screen.findByText('ACME')

    await user.selectOptions(screen.getByLabelText('Type de compte'), 'En compte')
    await user.selectOptions(screen.getByLabelText('Catégorie'), 'Particulier')

    expect(await screen.findByText('Aucun client ne correspond à ces filtres.')).toBeInTheDocument()
  })

  it('ouvre le popup d ajout et ajoute le client cree en tete de liste', async () => {
    const user = userEvent.setup()
    api.getClients.mockResolvedValueOnce([client()])
    afficher()
    await screen.findByText('ACME')

    await user.click(screen.getByRole('button', { name: /Ajouter un client/ }))
    expect(screen.getByText('ajout-popup')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'confirmer-ajout' }))

    expect(screen.queryByText('ajout-popup')).not.toBeInTheDocument()
    expect(screen.getByText('Nouveau Client')).toBeInTheDocument()
  })

  it('ferme le popup d ajout sans ajouter', async () => {
    const user = userEvent.setup()
    api.getClients.mockResolvedValueOnce([client()])
    afficher()
    await screen.findByText('ACME')

    await user.click(screen.getByRole('button', { name: /Ajouter un client/ }))
    await user.click(screen.getByRole('button', { name: 'fermer-ajout' }))

    expect(screen.queryByText('ajout-popup')).not.toBeInTheDocument()
  })

  it('ouvre le popup de modification et applique la modification', async () => {
    const user = userEvent.setup()
    api.getClients.mockResolvedValueOnce([client()])
    afficher()
    await screen.findByText('ACME')

    await user.click(screen.getByRole('button', { name: 'Modifier' }))
    expect(screen.getByText('modif-popup:ACME')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'confirmer-modif' }))

    expect(screen.queryByText(/modif-popup/)).not.toBeInTheDocument()
    expect(screen.getByText('Modifié')).toBeInTheDocument()
  })

  it('ne modifie que le client cible et laisse les autres inchanges', async () => {
    const user = userEvent.setup()
    api.getClients.mockResolvedValueOnce([
      client({ id_client: 1, nom_client: 'ACME' }),
      client({ id_client: 2, nom_client: 'Autre Client' }),
    ])
    afficher()
    await screen.findByText('ACME')

    await user.click(screen.getAllByRole('button', { name: 'Modifier' })[0])
    await user.click(screen.getByRole('button', { name: 'confirmer-modif' }))

    expect(screen.getByText('Modifié')).toBeInTheDocument()
    expect(screen.getByText('Autre Client')).toBeInTheDocument()
  })

  it('ferme le popup de modification sans modifier', async () => {
    const user = userEvent.setup()
    api.getClients.mockResolvedValueOnce([client()])
    afficher()
    await screen.findByText('ACME')

    await user.click(screen.getByRole('button', { name: 'Modifier' }))
    await user.click(screen.getByRole('button', { name: 'fermer-modif' }))

    expect(screen.queryByText(/modif-popup/)).not.toBeInTheDocument()
  })
})
