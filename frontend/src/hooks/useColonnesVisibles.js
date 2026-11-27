import { useEffect, useState } from 'react'

// Colonnes affichées d'un tableau, mémorisées dans le navigateur (localStorage) sous `cle`.
// `colonnes` : [{ key, label, defaut? }] — `defaut: false` = masquée tant que l'utilisateur ne l'a pas cochée.
export function useColonnesVisibles(cle, colonnes) {
  const parDefaut = colonnes.filter((c) => c.defaut !== false).map((c) => c.key)

  const [visibles, setVisibles] = useState(() => {
    try {
      const memorisees = JSON.parse(localStorage.getItem(cle) ?? 'null')
      if (Array.isArray(memorisees)) {
        const valides = memorisees.filter((k) => colonnes.some((c) => c.key === k))
        if (valides.length > 0) return valides
      }
    } catch {
      // localStorage indisponible ou contenu invalide : on retombe sur les colonnes par défaut.
    }
    return parDefaut
  })

  useEffect(() => {
    try {
      localStorage.setItem(cle, JSON.stringify(visibles))
    } catch {
      // Pas grave : le choix ne sera juste pas mémorisé.
    }
  }, [cle, visibles])

  return { visibles, setVisibles, reinitialiser: () => setVisibles(parDefaut) }
}
