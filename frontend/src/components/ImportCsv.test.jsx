import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ImportCsv from './ImportCsv'
import { api } from '../api'

vi.mock('../api', () => ({ api: { importerMissionsCsv: vi.fn() } }))

function fichierCsv(nom = 'missions.csv') {
  return new File(['a;b;c'], nom, { type: 'text/csv' })
}

describe('ImportCsv', () => {
  it("ajoute un fichier csv puis l'importe et affiche le bilan", async () => {
    const user = userEvent.setup()
    api.importerMissionsCsv.mockResolvedValueOnce({
      added: 10,
      alreadyPresent: 2,
      aAttribuer: 3,
      ignorees: 0,
      dateMin: '2026-01-01',
      dateMax: '2026-01-31',
    })
    const { container } = render(
      <MemoryRouter>
        <ImportCsv />
      </MemoryRouter>,
    )

    const input = container.querySelector('input[type="file"]')
    await user.upload(input, fichierCsv())

    expect(screen.getByText('missions.csv')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Importer/ }))

    expect(api.importerMissionsCsv).toHaveBeenCalled()
    expect(await screen.findByText('nouvelles courses')).toBeInTheDocument()
  })

  it("rejette un fichier qui n'est pas un .csv", () => {
    const { container } = render(
      <MemoryRouter>
        <ImportCsv />
      </MemoryRouter>,
    )

    // fireEvent (et non userEvent.upload) : on contourne volontairement le filtre `accept` du
    // selecteur de fichier pour verifier la validation faite par l'appli elle-meme (ajouter()).
    const input = container.querySelector('input[type="file"]')
    fireEvent.change(input, { target: { files: [new File(['x'], 'missions.txt', { type: 'text/plain' })] } })

    expect(screen.getByText(/seuls les fichiers \.csv sont acceptés/)).toBeInTheDocument()
  })

  it("affiche l'erreur de l'API quand l'import echoue", async () => {
    const user = userEvent.setup()
    api.importerMissionsCsv.mockRejectedValueOnce(new Error('Erreur API (500)'))
    const { container } = render(
      <MemoryRouter>
        <ImportCsv />
      </MemoryRouter>,
    )

    const input = container.querySelector('input[type="file"]')
    await user.upload(input, fichierCsv())
    await user.click(screen.getByRole('button', { name: /Importer/ }))

    expect(await screen.findByText(/Erreur API \(500\)/)).toBeInTheDocument()
  })

  it('accepte un fichier depose par glisser-deposer', () => {
    const { container } = render(
      <MemoryRouter>
        <ImportCsv />
      </MemoryRouter>,
    )

    const zone = container.querySelector('.import-csv-zone')
    fireEvent.dragOver(zone)
    fireEvent.drop(zone, { dataTransfer: { files: [fichierCsv('depose.csv')] } })

    expect(screen.getByText('depose.csv')).toBeInTheDocument()
  })
})
