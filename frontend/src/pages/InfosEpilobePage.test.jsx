import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import InfosEpilobePage from './InfosEpilobePage'

describe('InfosEpilobePage', () => {
  it('affiche le logo, le lien vers le site et les coordonnées EPILOBE', () => {
    render(<InfosEpilobePage />)

    expect(screen.getByAltText('EPILOBE')).toBeTruthy()
    const site = screen.getByRole('link', { name: /Visiter le site epilobe\.fr/ })
    expect(site.getAttribute('href')).toBe('https://www.epilobe.fr')
    expect(site.getAttribute('target')).toBe('_blank')
    expect(screen.getByRole('link', { name: '01 75 73 06 39' }).getAttribute('href')).toBe('tel:+33175730639')
    expect(screen.getByRole('link', { name: 'clients@epilobetransport.fr' }).getAttribute('href')).toBe(
      'mailto:clients@epilobetransport.fr',
    )
    expect(screen.getByText(/8 allée des Palombes/)).toBeTruthy()
    expect(screen.getByText(/astreinte téléphonique/)).toBeTruthy()
  })
})
