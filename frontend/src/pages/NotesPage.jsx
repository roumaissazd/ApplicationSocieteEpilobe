import NotesPanel from '../components/NotesPanel'

function NotesPage() {
  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Notes internes</div>
          <div className="page-subtitle">Discussion entre Admin et Planificateur</div>
        </div>
      </div>

      <NotesPanel />
    </>
  )
}

export default NotesPage
