import { useEffect, useState } from 'react'
import { api } from '../api'
import { IconMail, IconSparkles } from './Icons'
import './ResumeJourneeIa.css'

// Carte « Résumé IA de la journée » de l'Historique de planification : le planificateur choisit une
// date, l'IA rédige un résumé à partir des chiffres réels de ce jour, puis il peut se l'envoyer par
// e-mail (toujours à l'adresse de son propre compte).
function ResumeJourneeIa({ dateMin, dateMax }) {
  const [date, setDate] = useState('')
  const [resume, setResume] = useState(null)
  const [generation, setGeneration] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [envoyeA, setEnvoyeA] = useState(null)

  // Par défaut : la dernière journée de l'historique, dès qu'elle est connue.
  useEffect(() => {
    if (!date && dateMax) setDate(dateMax)
  }, [date, dateMax])

  function changerDate(valeur) {
    setDate(valeur)
    setResume(null)
    setEnvoyeA(null)
    setErreur(null)
  }

  async function generer() {
    setGeneration(true)
    setErreur(null)
    setEnvoyeA(null)
    try {
      setResume(await api.genererResumeJournee(date))
    } catch (err) {
      setErreur(err.message)
    } finally {
      setGeneration(false)
    }
  }

  async function envoyer() {
    setEnvoi(true)
    setErreur(null)
    try {
      const reponse = await api.envoyerResumeJournee(date)
      setEnvoyeA(reponse.destinataire)
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <section className="hist-card resume-ia">
      <div className="hist-card-header">
        <h2>
          <span className="resume-ia-pastille" aria-hidden="true">
            <IconSparkles width={14} height={14} />
          </span>
          Résumé IA de la journée
        </h2>
      </div>
      <div className="hist-card-body resume-ia-corps">
        <div className="resume-ia-commandes">
          <label className="resume-ia-date">
            <span>Journée</span>
            <input
              type="date"
              value={date}
              min={dateMin || undefined}
              max={dateMax || undefined}
              onChange={(e) => changerDate(e.target.value)}
            />
          </label>
          <button type="button" className="btn btn-primary" disabled={!date || generation} onClick={generer}>
            <IconSparkles width={16} height={16} aria-hidden="true" />
            {generation ? 'Génération…' : 'Générer le résumé'}
          </button>
          {resume && resume.totalCourses > 0 && (
            <button type="button" className="btn btn-secondary" disabled={envoi} onClick={envoyer}>
              <IconMail width={16} height={16} aria-hidden="true" />
              {envoi ? 'Envoi…' : 'Envoyer par e-mail'}
            </button>
          )}
        </div>

        {erreur && <div className="alert alert-danger">{erreur}</div>}
        {envoyeA && <div className="alert alert-success">Résumé envoyé à {envoyeA}.</div>}


        {resume && (
          <div className="resume-ia-resultat">
            <p className="resume-ia-jour">{resume.jour}</p>
            <p className="resume-ia-texte">{resume.texte}</p>
            {!resume.texteIa && resume.totalCourses > 0 && (
              <p className="resume-ia-note">IA indisponible : résumé automatique à partir des mêmes chiffres.</p>
            )}

            {resume.pointsAttention.length > 0 && (
              <div className="resume-ia-attention">
                <strong>Points d'attention</strong>
                <ul>
                  {resume.pointsAttention.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            )}

            {resume.totalCourses > 0 && (
              <dl className="resume-ia-indicateurs">
                {resume.indicateurs.map((i) => (
                  <div key={i.libelle}>
                    <dt>{i.libelle}</dt>
                    <dd>{i.valeur}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

export default ResumeJourneeIa
