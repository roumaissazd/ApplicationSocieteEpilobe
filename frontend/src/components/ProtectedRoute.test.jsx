import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AdminRoute, CanWriteRoute, ProtectedRoute } from './ProtectedRoute'
import { useAuth } from '../context/AuthContext'

vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }))
vi.mock('../pages/auth/PendingApprovalPage', () => ({ default: () => <div>en-attente</div> }))

function renderAvec(element) {
  return render(
    <MemoryRouter initialEntries={['/prive']}>
      <Routes>
        <Route element={element}>
          <Route path="/prive" element={<div>contenu-prive</div>} />
        </Route>
        <Route path="/login" element={<div>page-login</div>} />
        <Route path="/" element={<div>accueil</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ProtectedRoute', () => {
  it('affiche un loader pendant la verification de session', () => {
    useAuth.mockReturnValue({ isAuthenticated: false, isPending: false, verificationEnCours: true })

    renderAvec(<ProtectedRoute />)

    expect(screen.queryByText('contenu-prive')).not.toBeInTheDocument()
    expect(screen.queryByText('page-login')).not.toBeInTheDocument()
  })

  it('redirige vers /login si non authentifie', () => {
    useAuth.mockReturnValue({ isAuthenticated: false, isPending: false, verificationEnCours: false })

    renderAvec(<ProtectedRoute />)

    expect(screen.getByText('page-login')).toBeInTheDocument()
  })

  it('affiche la page de compte en attente si le role n est pas encore attribue', () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isPending: true, verificationEnCours: false })

    renderAvec(<ProtectedRoute />)

    expect(screen.getByText('en-attente')).toBeInTheDocument()
  })

  it('affiche le contenu protege si authentifie et actif', () => {
    useAuth.mockReturnValue({ isAuthenticated: true, isPending: false, verificationEnCours: false })

    renderAvec(<ProtectedRoute />)

    expect(screen.getByText('contenu-prive')).toBeInTheDocument()
  })
})

describe('AdminRoute', () => {
  it('redirige vers / si non admin', () => {
    useAuth.mockReturnValue({ isAdmin: false })

    renderAvec(<AdminRoute />)

    expect(screen.getByText('accueil')).toBeInTheDocument()
  })

  it('affiche le contenu si admin', () => {
    useAuth.mockReturnValue({ isAdmin: true })

    renderAvec(<AdminRoute />)

    expect(screen.getByText('contenu-prive')).toBeInTheDocument()
  })
})

describe('CanWriteRoute', () => {
  it('redirige vers / si lecture seule', () => {
    useAuth.mockReturnValue({ canWrite: false })

    renderAvec(<CanWriteRoute />)

    expect(screen.getByText('accueil')).toBeInTheDocument()
  })

  it('affiche le contenu si autorise a ecrire', () => {
    useAuth.mockReturnValue({ canWrite: true })

    renderAvec(<CanWriteRoute />)

    expect(screen.getByText('contenu-prive')).toBeInTheDocument()
  })
})
