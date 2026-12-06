import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import Pagination from './Pagination'

describe('Pagination', () => {
  it('ne rend rien quand il n y a aucun resultat', () => {
    const { container } = render(
      <Pagination page={1} totalPages={1} onPageChange={vi.fn()} pageSize={25} onPageSizeChange={vi.fn()} total={0} />,
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('affiche la plage et le total sans controles quand il n y a qu une page', () => {
    const { container } = render(
      <Pagination page={1} totalPages={1} onPageChange={vi.fn()} pageSize={25} onPageSizeChange={vi.fn()} total={42} />,
    )

    const infos = within(container.querySelector('.pager-info'))
    expect(infos.getByText('1')).toBeInTheDocument()
    expect(infos.getByText('25')).toBeInTheDocument()
    expect(infos.getByText('42')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Page suivante' })).not.toBeInTheDocument()
  })

  it('ajoute la taille de page personnalisee a la liste triee', () => {
    render(
      <Pagination page={1} totalPages={1} onPageChange={vi.fn()} pageSize={10} onPageSizeChange={vi.fn()} total={10} />,
    )

    const options = screen.getAllByRole('option').map((o) => o.textContent)
    expect(options).toEqual(['10', '25', '50', '100'])
  })

  it('change la taille de page', async () => {
    const user = userEvent.setup()
    const onPageSizeChange = vi.fn()
    render(
      <Pagination
        page={1}
        totalPages={1}
        onPageChange={vi.fn()}
        pageSize={25}
        onPageSizeChange={onPageSizeChange}
        total={42}
      />,
    )

    await user.selectOptions(screen.getByLabelText('Lignes par page'), '50')

    expect(onPageSizeChange).toHaveBeenCalledWith(50)
  })

  it('affiche les controles et les ellipses, et permet de changer de page', async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(
      <Pagination
        page={10}
        totalPages={40}
        onPageChange={onPageChange}
        pageSize={25}
        onPageSizeChange={vi.fn()}
        total={1000}
      />,
    )

    expect(screen.getAllByText('…')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Première page' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Page précédente' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Page suivante' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Dernière page' })).not.toBeDisabled()
    expect(screen.getByRole('button', { name: 'Page 10' })).toHaveAttribute('aria-current', 'page')

    await user.click(screen.getByRole('button', { name: 'Page 9' }))
    expect(onPageChange).toHaveBeenCalledWith(9)

    await user.click(screen.getByRole('button', { name: 'Page précédente' }))
    expect(onPageChange).toHaveBeenCalledWith(9)

    await user.click(screen.getByRole('button', { name: 'Page suivante' }))
    expect(onPageChange).toHaveBeenCalledWith(11)

    await user.click(screen.getByRole('button', { name: 'Première page' }))
    expect(onPageChange).toHaveBeenCalledWith(1)

    await user.click(screen.getByRole('button', { name: 'Dernière page' }))
    expect(onPageChange).toHaveBeenCalledWith(40)
  })

  it('desactive precedente/premiere sur la premiere page et suivante/derniere sur la derniere', () => {
    const { rerender } = render(
      <Pagination page={1} totalPages={40} onPageChange={vi.fn()} pageSize={25} onPageSizeChange={vi.fn()} total={1000} />,
    )
    expect(screen.getByRole('button', { name: 'Première page' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Page précédente' })).toBeDisabled()

    rerender(
      <Pagination page={40} totalPages={40} onPageChange={vi.fn()} pageSize={25} onPageSizeChange={vi.fn()} total={1000} />,
    )
    expect(screen.getByRole('button', { name: 'Page suivante' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Dernière page' })).toBeDisabled()
  })
})
