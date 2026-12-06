import { describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ColumnPicker from './ColumnPicker'

const COLONNES = [
  { key: 'nom', label: 'Nom' },
  { key: 'email', label: 'Email' },
]

describe('ColumnPicker', () => {
  it('affiche le compte de colonnes visibles et ouvre le panneau au clic', async () => {
    const user = userEvent.setup()
    render(<ColumnPicker colonnes={COLONNES} visibles={['nom']} onChange={vi.fn()} onReset={vi.fn()} />)

    expect(screen.getByText('1/2')).toBeInTheDocument()
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Colonnes/ }))

    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('coche une colonne absente l ajoute', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<ColumnPicker colonnes={COLONNES} visibles={['nom']} onChange={onChange} onReset={vi.fn()} />)
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))

    await user.click(screen.getByLabelText('Email'))

    expect(onChange).toHaveBeenCalledWith(['nom', 'email'])
  })

  it('decoche une colonne visible la retire, sauf si c est la derniere', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { rerender } = render(
      <ColumnPicker colonnes={COLONNES} visibles={['nom', 'email']} onChange={onChange} onReset={vi.fn()} />,
    )
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(screen.getByLabelText('Email'))
    expect(onChange).toHaveBeenCalledWith(['nom'])

    rerender(<ColumnPicker colonnes={COLONNES} visibles={['nom']} onChange={onChange} onReset={vi.fn()} />)
    onChange.mockClear()
    await user.click(screen.getByLabelText('Nom'))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('Tout et Par defaut declenchent les callbacks correspondants', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const onReset = vi.fn()
    render(<ColumnPicker colonnes={COLONNES} visibles={['nom']} onChange={onChange} onReset={onReset} />)
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))

    await user.click(screen.getByRole('button', { name: 'Tout' }))
    expect(onChange).toHaveBeenCalledWith(['nom', 'email'])

    await user.click(screen.getByRole('button', { name: 'Par défaut' }))
    expect(onReset).toHaveBeenCalled()
  })

  it('se ferme au clic en dehors et a la touche Echap', async () => {
    const user = userEvent.setup()
    render(
      <div>
        <div data-testid="dehors">dehors</div>
        <ColumnPicker colonnes={COLONNES} visibles={['nom']} onChange={vi.fn()} onReset={vi.fn()} />
      </div>,
    )
    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.mouseDown(screen.getByTestId('dehors'))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
