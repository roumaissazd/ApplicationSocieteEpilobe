function ContactPage() {
  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Contact</div>
          <div className="page-subtitle">Structure d'accueil du projet</div>
        </div>
      </div>
      <div className="card">
        <div className="card-body">
          <h4>EPILOBE – Transport adapté</h4>
          <p className="text-muted" style={{ marginTop: 6 }}>
            8 Allée des Palombes, 77185 Lognes
          </p>
          <p style={{ marginTop: 12 }}>
            <a href="https://www.epilobe.fr" target="_blank" rel="noreferrer">www.epilobe.fr</a>
          </p>
          <p style={{ marginTop: 16 }}>
            <strong>Tuteur entreprise :</strong> Hatem Berriche — Gérant et chef de projet innovation
          </p>
        </div>
      </div>
    </>
  )
}

export default ContactPage
