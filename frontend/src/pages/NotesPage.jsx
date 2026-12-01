import { useEffect } from 'react'
import NotesPanel from '../components/NotesPanel'
import { useNotesUnread } from '../context/NotesUnreadContext'

function NotesPage() {
  const { marquerVu } = useNotesUnread()

  useEffect(() => {
    marquerVu()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
