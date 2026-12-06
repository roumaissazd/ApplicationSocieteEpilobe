import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SearchProvider, useSearch, usePageSearch } from './SearchContext'

function Consommateur() {
  const { query, setQuery, placeholder } = useSearch()
  return (
    <div>
      <div data-testid="placeholder">{placeholder}</div>
      <div data-testid="query">{query}</div>
      <input aria-label="recherche" value={query} onChange={(e) => setQuery(e.target.value)} />
    </div>
  )
}

function Page({ titre }) {
  const query = usePageSearch(titre)
  return <div data-testid="page-query">{query}</div>
}

function Wrapper({ titre }) {
  return (
    <SearchProvider>
      <Page titre={titre} />
      <Consommateur />
    </SearchProvider>
  )
}

describe('SearchContext', () => {
  it('expose une recherche vide et un placeholder par defaut', () => {
    render(
      <SearchProvider>
        <Consommateur />
      </SearchProvider>,
    )

    expect(screen.getByTestId('placeholder')).toHaveTextContent('Rechercher...')
    expect(screen.getByTestId('query')).toHaveTextContent('')
  })

  it('setQuery met a jour la recherche', async () => {
    const user = userEvent.setup()
    render(
      <SearchProvider>
        <Consommateur />
      </SearchProvider>,
    )

    await user.type(screen.getByLabelText('recherche'), 'abc')

    expect(screen.getByTestId('query')).toHaveTextContent('abc')
  })

  it('usePageSearch definit le placeholder de la page et le change au changement de page', () => {
    const { rerender } = render(<Wrapper titre="Page A" />)
    expect(screen.getByTestId('placeholder')).toHaveTextContent('Page A')

    rerender(<Wrapper titre="Page B" />)

    expect(screen.getByTestId('placeholder')).toHaveTextContent('Page B')
  })

  it('useSearch hors SearchProvider leve une erreur explicite', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => render(<Consommateur />)).toThrow('useSearch doit être utilisé dans un SearchProvider')

    spy.mockRestore()
  })
})
