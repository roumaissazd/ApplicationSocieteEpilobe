import { createContext, useContext, useEffect, useState } from 'react'

const SearchContext = createContext(null)

export function SearchProvider({ children }) {
  const [query, setQuery] = useState('')
  const [placeholder, setPlaceholder] = useState('Rechercher...')

  return (
    <SearchContext.Provider value={{ query, setQuery, placeholder, setPlaceholder }}>
      {children}
    </SearchContext.Provider>
  )
}

export function useSearch() {
  const ctx = useContext(SearchContext)
  if (!ctx) throw new Error('useSearch doit être utilisé dans un SearchProvider')
  return ctx
}

// À appeler dans une page pour déclarer son placeholder de recherche et
// réinitialiser la recherche à chaque changement de page.
export function usePageSearch(placeholder) {
  const { query, setQuery, setPlaceholder } = useSearch()

  useEffect(() => {
    setPlaceholder(placeholder)
    setQuery('')
    return () => setQuery('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeholder])

  return query
}
