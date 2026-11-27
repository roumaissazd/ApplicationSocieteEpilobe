// Barre de filtres d'affichage au-dessus d'un tableau.
// `filtres` : [{ cle, label, options: [{ value, label }] }] ; `valeurs` : { [cle]: valeur choisie ('' = tous) }.
// `extra` : filtres spécifiques à une page (ex. une période) ; `actions` : boutons à droite (ex. « Colonnes »).
function FilterBar({ filtres, valeurs, onChange, nbActifs, nbResultats, onReset, extra, actions }) {
  return (
    <div className="filtres">
      {filtres.map((f) => (
        <div className="filtre" key={f.cle}>
          <label htmlFor={`filtre-${f.cle}`}>{f.label}</label>
          <select
            id={`filtre-${f.cle}`}
            className={valeurs[f.cle] ? 'actif' : undefined}
            value={valeurs[f.cle]}
            onChange={(e) => onChange(f.cle, e.target.value)}
          >
            <option value="">Tous</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      ))}

      {extra}

      <div className="filtres-actions">
        {nbActifs > 0 && (
          <>
            <span className="filtres-compte">
              <strong>{nbResultats}</strong> résultat(s)
            </span>
            <button type="button" className="filtres-reset" onClick={onReset}>
              Réinitialiser ({nbActifs})
            </button>
          </>
        )}
        {actions}
      </div>
    </div>
  )
}

export default FilterBar
