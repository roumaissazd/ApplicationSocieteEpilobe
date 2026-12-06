import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import FilterBar from './FilterBar'

const FILTRES = [
  {
    cle: 'statut',
    label: 'Statut',
    options: [
      { value: 'ouvert', label: 'Ouvert' },
      { value: 'ferme', label: 'Fermé' },
    ],
  },
]

describe('FilterBar', () => {
  it('affiche un select par filtre avec l option Tous et les options fournies', () => {
    render(
      <FilterBar filtres={FILTRES} valeurs={{ statut: '' }} onChange={vi.fn()} nbActifs={0} nbResultats={0} onReset={vi.fn()} />,
    )

    expect(screen.getByLabelText('Statut')).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Tous' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Ouvert' })).toBeInTheDocument()
  })

  it('appelle onChange avec la cle et la valeur choisie', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <FilterBar filtres={FILTRES} valeurs={{ statut: '' }} onChange={onChange} nbActifs={0} nbResultats={0} onReset={vi.fn()} />,
    )

    await user.selectOptions(screen.getByLabelText('Statut'), 'ouvert')

    expect(onChange).toHaveBeenCalledWith('statut', 'ouvert')
  })

  it('marque le select actif et affiche le compte de resultats et le reset quand un filtre est actif', async () => {
    const user = userEvent.setup()
    const onReset = vi.fn()
    render(
      <FilterBar
        filtres={FILTRES}
        valeurs={{ statut: 'ouvert' }}
        onChange={vi.fn()}
        nbActifs={1}
        nbResultats={7}
        onReset={onReset}
      />,
    )

    expect(screen.getByLabelText('Statut')).toHaveClass('actif')
    expect(screen.getByText('7')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Réinitialiser/ }))
    expect(onReset).toHaveBeenCalled()
  })

  it('ne montre pas le compte/reset quand aucun filtre actif, et affiche extra/actions', () => {
    render(
      <FilterBar
        filtres={FILTRES}
        valeurs={{ statut: '' }}
        onChange={vi.fn()}
        nbActifs={0}
        nbResultats={0}
        onReset={vi.fn()}
        extra={<div data-testid="extra">extra</div>}
        actions={<div data-testid="actions">actions</div>}
      />,
    )

    expect(screen.queryByRole('button', { name: /Réinitialiser/ })).not.toBeInTheDocument()
    expect(screen.getByTestId('extra')).toBeInTheDocument()
    expect(screen.getByTestId('actions')).toBeInTheDocument()
  })
})
