import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useSearch } from '../context/SearchContext'
import { useAuth } from '../context/AuthContext'
import { NotesUnreadProvider, useNotesUnread } from '../context/NotesUnreadContext'
import ProfileMenu from '../components/ProfileMenu'
import {
  IconBuilding,
  IconCalendar,
  IconGrid,
  IconHistory,
  IconHome,
  IconLogout,
  IconMail,
  IconMessageCircle,
  IconRoute,
  IconSearch,
  IconShield,
  IconUsers,
} from '../components/Icons'
import './Layout.css'

const navItems = [
  { to: '/', label: 'Tableau de bord', icon: IconGrid, end: true },
  { to: '/planning', label: 'Planning', icon: IconCalendar },
  { to: '/courses', label: 'Courses', icon: IconRoute },
  { to: '/chauffeurs', label: 'Chauffeurs', icon: IconUsers },
  { to: '/clients', label: 'Clients', icon: IconBuilding },
  { to: '/contacts', label: 'Contacts', icon: IconMail },
  { to: '/historique', label: 'Historique', icon: IconHistory },
]

function Layout() {
  return (
    <NotesUnreadProvider>
      <LayoutInner />
    </NotesUnreadProvider>
  )
}

function LayoutInner() {
  const { query, setQuery, placeholder } = useSearch()
  const { isAdmin, canWrite, logout } = useAuth()
  const { nonLus } = useNotesUnread()
  const navigate = useNavigate()

  function onLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <span className="sidebar-brand-mark">E</span>
          <div>
            <div className="sidebar-brand-text">EpilobeAI</div>
            <div className="sidebar-brand-sub">Transport adapté</div>
          </div>
        </div>
        <nav className="sidebar-nav">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}>
              <Icon className="sidebar-link-icon" />
              <span>{label}</span>
            </NavLink>
          ))}
          {canWrite && (
            <NavLink to="/notes" className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}>
              <IconMessageCircle className="sidebar-link-icon" />
              <span>Notes internes</span>
              {nonLus > 0 && <span className="sidebar-link-badge">{nonLus > 9 ? '9+' : nonLus}</span>}
            </NavLink>
          )}
          {isAdmin && (
            <NavLink to="/utilisateurs" className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}>
              <IconShield className="sidebar-link-icon" />
              <span>Utilisateurs</span>
            </NavLink>
          )}
        </nav>
      </aside>

      <div className="app-main">
        <header className="app-navbar">
          <div className="app-navbar-left">
            <Link to="/" className="navbar-action">
              <IconHome />
              <span>Accueil</span>
            </Link>
            <Link to="/contact" className="navbar-action">
              <IconMail />
              <span>Contact</span>
            </Link>
          </div>
          <div className="app-navbar-search">
            <IconSearch className="navbar-search-icon" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              aria-label="Rechercher"
            />
          </div>
          <div className="app-navbar-right">
            <ProfileMenu />
            <button type="button" className="navbar-action navbar-logout" onClick={onLogout}>
              <IconLogout />
              <span>Déconnexion</span>
            </button>
          </div>
        </header>
        <main className="app-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default Layout
