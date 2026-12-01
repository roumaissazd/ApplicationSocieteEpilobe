import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { IconCheck, IconFile, IconTrash, IconUpload, IconX } from './Icons'
import { formatNombre } from '../utils/statistiques'
import { formaterTaille, estFichierCsv, TAILLE_MAX_CSV } from '../utils/importCsv'
import './ImportCsv.css'

function formatDate(iso) {
  if (!iso) return ''
  return new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR')
}

// Zone d'envoi des exports Wayplan (.csv) : glisser-déposer ou « Parcourir », plusieurs fichiers possibles,
// envoyés l'un après l'autre. Ré-envoyer un fichier déjà importé est sans danger (doublons ignorés).
function ImportCsv() {
  const [fichiers, setFichiers] = useState([])
  const [survol, setSurvol] = useState(false)
  const [enCours, setEnCours] = useState(false)
  const [refuses, setRefuses] = useState([])
  const champ = useRef(null)
  const compteur = useRef(0)

  function ajouter(liste) {
    const nouveaux = []
    const rejetes = []
    for (const fichier of Array.from(liste)) {
      if (!estFichierCsv(fichier.name)) rejetes.push(`${fichier.name} : seuls les fichiers .csv sont acceptés`)
      else if (fichier.size > TAILLE_MAX_CSV) rejetes.push(`${fichier.name} : fichier trop volumineux (150 Mo max)`)
      else nouveaux.push({ id: ++compteur.current, fichier, etat: 'attente' })
    }
    setRefuses(rejetes)
    setFichiers((courants) => [...courants.filter((f) => f.etat !== 'ok'), ...nouveaux])
  }

  function majFichier(id, changements) {
    setFichiers((courants) => courants.map((f) => (f.id === id ? { ...f, ...changements } : f)))
  }

  async function importer() {
    setEnCours(true)
    setRefuses([])
    for (const { id, fichier } of fichiers.filter((f) => f.etat === 'attente' || f.etat === 'erreur')) {
      majFichier(id, { etat: 'envoi', message: null })
      try {
        const resultat = await api.importerMissionsCsv(fichier)
        majFichier(id, { etat: 'ok', resultat })
      } catch (err) {
        majFichier(id, { etat: 'erreur', message: err.message })
      }
    }
    setEnCours(false)
  }

  const aEnvoyer = fichiers.filter((f) => f.etat === 'attente' || f.etat === 'erreur').length
  const termines = fichiers.filter((f) => f.etat === 'ok')

  return (
    <section className="import-csv" aria-label="Importer des fichiers CSV">
      <header className="import-csv-entete">
        <div>
          <h2>Importer des fichiers CSV</h2>
          <p>
            Exports de missions Wayplan (séparateur « ; »). Les nouvelles courses rejoignent la base de planification ;
            celles déjà présentes sont ignorées.
          </p>
        </div>
      </header>

      <div
        className={`import-csv-zone${survol ? ' survol' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setSurvol(true)
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(e) => {
          e.preventDefault()
          setSurvol(false)
          if (!enCours) ajouter(e.dataTransfer.files)
        }}
      >
        <IconUpload width={28} height={28} aria-hidden="true" />
        <div className="import-csv-zone-texte">
          <strong>Glisse tes fichiers .csv ici</strong>
          <span>ou</span>
        </div>
        <button type="button" className="btn btn-primary" disabled={enCours} onClick={() => champ.current?.click()}>
          Parcourir…
        </button>
        <input
          ref={champ}
          type="file"
          accept=".csv,text/csv"
          multiple
          hidden
          onChange={(e) => {
            ajouter(e.target.files)
            e.target.value = ''
          }}
        />
      </div>

      {refuses.length > 0 && (
        <div className="alert alert-danger">
          {refuses.map((r) => (
            <div key={r}>{r}</div>
          ))}
        </div>
      )}

      {fichiers.length > 0 && (
        <ul className="import-csv-liste">
          {fichiers.map((f) => (
            <li key={f.id} className={`import-csv-fichier ${f.etat}`}>
              <IconFile width={18} height={18} aria-hidden="true" />
              <div className="import-csv-fichier-infos">
                <span className="import-csv-nom">{f.fichier.name}</span>
                <span className="import-csv-detail">
                  {formaterTaille(f.fichier.size)}
                  {f.etat === 'envoi' && ' · import en cours…'}
                  {f.etat === 'erreur' && <span className="import-csv-erreur"> · {f.message}</span>}
                  {f.etat === 'ok' && (
                    <span className="import-csv-ok">
                      {' '}
                      · <IconCheck width={13} height={13} aria-hidden="true" /> {formatNombre(f.resultat.added)} ajoutée(s),{' '}
                      {formatNombre(f.resultat.alreadyPresent)} déjà présente(s)
                      {f.resultat.ignorees > 0 && `, ${formatNombre(f.resultat.ignorees)} ligne(s) ignorée(s)`}
                    </span>
                  )}
                </span>
              </div>
              {(f.etat === 'attente' || f.etat === 'erreur') && !enCours && (
                <button
                  type="button"
                  className="import-csv-retirer"
                  aria-label={`Retirer ${f.fichier.name}`}
                  onClick={() => setFichiers((courants) => courants.filter((x) => x.id !== f.id))}
                >
                  <IconTrash width={16} height={16} />
                </button>
              )}
              {f.etat === 'envoi' && <span className="spinner" aria-hidden="true" />}
            </li>
          ))}
        </ul>
      )}

      <div className="import-csv-actions">
        <button type="button" className="btn btn-primary" disabled={enCours || aEnvoyer === 0} onClick={importer}>
          {enCours ? 'Import en cours…' : `Importer${aEnvoyer > 0 ? ` (${aEnvoyer})` : ''}`}
        </button>
        {fichiers.length > 0 && !enCours && (
          <button type="button" className="import-csv-lien" onClick={() => setFichiers([])}>
            <IconX width={13} height={13} aria-hidden="true" /> Vider la liste
          </button>
        )}
      </div>

      {termines.length > 0 && (
        <div className="import-csv-bilan">
          <div className="import-csv-bilan-chiffres">
            <div>
              <strong>{formatNombre(termines.reduce((s, f) => s + f.resultat.added, 0))}</strong>
              <span>nouvelles courses</span>
            </div>
            <div>
              <strong>{formatNombre(termines.reduce((s, f) => s + f.resultat.aAttribuer, 0))}</strong>
              <span>à attribuer</span>
            </div>
            <div>
              <strong>{formatNombre(termines.reduce((s, f) => s + f.resultat.alreadyPresent, 0))}</strong>
              <span>déjà présentes</span>
            </div>
          </div>
          {termines.some((f) => f.resultat.dateMin) && (
            <p>
              Période ajoutée :{' '}
              {formatDate(
                termines.map((f) => f.resultat.dateMin).filter(Boolean).sort((a, b) => a.localeCompare(b))[0],
              )}{' '}
              →{' '}
              {formatDate(
                termines
                  .map((f) => f.resultat.dateMax)
                  .filter(Boolean)
                  .sort((a, b) => a.localeCompare(b))
                  .at(-1),
              )}
              .{' '}
              <Link to="/historique-planification">Voir dans l'historique de planification ›</Link>
            </p>
          )}
        </div>
      )}
    </section>
  )
}

export default ImportCsv
