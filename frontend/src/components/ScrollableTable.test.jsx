import { describe, expect, it } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import ScrollableTable from './ScrollableTable'

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

function definirDimensions(el, { clientWidth, scrollWidth }) {
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: clientWidth })
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scrollWidth })
}

describe('ScrollableTable', () => {
  it('masque la barre de defilement quand le contenu ne depasse pas', () => {
    window.ResizeObserver = FakeResizeObserver
    render(
      <ScrollableTable>
        <div>contenu</div>
      </ScrollableTable>,
    )

    expect(screen.getByLabelText('Défiler à gauche').closest('.scroll-table-bar')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
  })

  it('affiche la barre et deplace le contenu quand il depasse', () => {
    window.ResizeObserver = FakeResizeObserver
    const { container } = render(
      <ScrollableTable>
        <div>contenu</div>
      </ScrollableTable>,
    )
    const zone = container.querySelector('.scroll-table-container')
    definirDimensions(zone, { clientWidth: 100, scrollWidth: 400 })
    fireEvent.scroll(zone)

    expect(screen.getByLabelText('Défiler à gauche').closest('.scroll-table-bar')).toHaveAttribute(
      'aria-hidden',
      'false',
    )

    fireEvent.click(screen.getByLabelText('Défiler à droite'))
    expect(zone.scrollLeft).toBeGreaterThan(0)

    fireEvent.click(screen.getByLabelText('Défiler à gauche'))
    expect(zone.scrollLeft).toBe(0)
  })

  it('reagit a un redimensionnement de la fenetre', () => {
    window.ResizeObserver = FakeResizeObserver
    const { container } = render(
      <ScrollableTable>
        <div>contenu</div>
      </ScrollableTable>,
    )
    const zone = container.querySelector('.scroll-table-container')
    definirDimensions(zone, { clientWidth: 100, scrollWidth: 400 })

    fireEvent(window, new Event('resize'))

    expect(screen.getByLabelText('Défiler à gauche').closest('.scroll-table-bar')).toHaveAttribute(
      'aria-hidden',
      'false',
    )
  })
})
