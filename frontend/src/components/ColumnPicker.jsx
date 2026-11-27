import { useEffect, useRef, useState } from 'react'
import { IconColumns } from './Icons'
import './ColumnPicker.css'

function ColumnPicker({ colonnes, visibles, onChange, onReset }) {
  const [ouvert, setOuvert] = useState(false)
  const racine = useRef(null)

  useEffect(() => {
    if (!ouvert) return

    function onClicDehors(e) {
      if (racine.current && !racine.current.contains(e.target)) setOuvert(false)
    }
    function onTouche(e) {
      if (e.key === 'Escape') setOuvert(false)
    }
    document.addEventListener('mousedown', onClicDehors)
    document.addEventListener('keydown', onTouche)
    return () => {
      document.removeEventListener('mousedown', onClicDehors)
      document.removeEventListener('keydown', onTouche)
    }
  }, [ouvert])

  function basculer(cle) {
    const ensemble = new Set(visibles)
    if (ensemble.has(cle)) {
      if (ensemble.size === 1) return // au moins une colonne reste affichée
      ensemble.delete(cle)
    } else {
      ensemble.add(cle)
    }
    onChange([...ensemble])
  }

  return (
    <div className="colpicker" ref={racine}>
      <button
        type="button"
        className={`colpicker-btn${ouvert ? ' ouvert' : ''}`}
        onClick={() => setOuvert((v) => !v)}
        aria-haspopup="true"
        aria-expanded={ouvert}
      >
        <IconColumns width={15} height={15} />
        Colonnes
        <span className="colpicker-compte">
          {visibles.length}/{colonnes.length}
        </span>
      </button>

      {ouvert && (
        <div className="colpicker-panneau" role="menu">
          <div className="colpicker-entete">
            <span>Colonnes affichées</span>
            <div className="colpicker-actions">
              <button type="button" onClick={() => onChange(colonnes.map((c) => c.key))}>
                Tout
              </button>
              <button type="button" onClick={onReset}>
                Par défaut
              </button>
            </div>
          </div>
          <ul className="colpicker-liste">
            {colonnes.map((c) => (
              <li key={c.key}>
                <label>
                  <input type="checkbox" checked={visibles.includes(c.key)} onChange={() => basculer(c.key)} />
                  <span>{c.label}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export default ColumnPicker
