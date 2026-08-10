function Loader({ label = 'Chargement...' }) {
  return (
    <div className="loader-row">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  )
}

export default Loader
