import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useSearch } from '../context/SearchContext'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { NotesUnreadProvider, useNotesUnread } from '../context/NotesUnreadContext'
import ProfileMenu from '../components/ProfileMenu'
import AssistantBubble from '../components/AssistantBubble'
import {
  IconBarChart,
  IconBuilding,
  IconGrid,
  IconHistory,
  IconHome,
  IconLogout,
  IconMail,
  IconMessageCircle,
  IconMoon,
  IconRoute,
  IconSearch,
  IconShield,
  IconSidebar,
  IconSparkles,
  IconSun,
  IconUsers,
} from '../components/Icons'
import './Layout.css'

const CLE_SIDEBAR = 'epilobe-sidebar-ouverte'
const REQUETE_MOBILE = '(max-width: 860px)'

const navSectionsBase = [
  {
    label: 'Pilotage',
    items: [
      { to: '/', label: 'Tableau de bord', icon: IconGrid, end: true },
      { to: '/historique-planification', label: 'Historique planification', icon: IconBarChart },
    ],
  },
  {
    label: 'Données',
    items: [
      { to: '/courses', label: 'Courses', icon: IconRoute },
      { to: '/chauffeurs', label: 'Chauffeurs', icon: IconUsers },
      { to: '/clients', label: 'Clients', icon: IconBuilding },
      { to: '/contacts', label: 'Contacts', icon: IconMail },
      { to: '/historique', label: 'Historique des courses', icon: IconHistory },
    ],
  },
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
  const { theme, basculerTheme } = useTheme()
  const { nonLus } = useNotesUnread()
  const navigate = useNavigate()

  const [estMobile, setEstMobile] = useState(() => window.matchMedia(REQUETE_MOBILE).matches)
  const [sidebarOuverte, setSidebarOuverte] = useState(() => {
    if (window.matchMedia(REQUETE_MOBILE).matches) return false
    try {
      const sauvegarde = localStorage.getItem(CLE_SIDEBAR)
      return sauvegarde === null ? true : sauvegarde === 'true'
    } catch {
      return true
    }
  })

  // En dessous du seuil mobile, le menu passe en panneau superposé (replié par défaut) ;
  // au-dessus, on retrouve la préférence du desktop (repliée ou non) sauvegardée.
  useEffect(() => {
    const mql = window.matchMedia(REQUETE_MOBILE)
    function onChange(e) {
      setEstMobile(e.matches)
      if (e.matches) {
        setSidebarOuverte(false)
        return
      }
      try {
        const sauvegarde = localStorage.getItem(CLE_SIDEBAR)
        setSidebarOuverte(sauvegarde === null ? true : sauvegarde === 'true')
      } catch {
        setSidebarOuverte(true)
      }
    }
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  function onBasculerSidebar() {
    setSidebarOuverte((etatActuel) => {
      const nouvelEtat = !etatActuel
      if (!estMobile) {
        try {
          localStorage.setItem(CLE_SIDEBAR, String(nouvelEtat))
        } catch {
          // localStorage indisponible (navigation privée...) : la préférence ne persiste pas, sans bloquer l'UI.
        }
      }
      return nouvelEtat
    })
  }

  function onLienCliqueMobile() {
    if (estMobile) setSidebarOuverte(false)
  }

  const navSections = [
    ...navSectionsBase.map((section) =>
      section.label === 'Pilotage' && canWrite
        ? { ...section, items: [...section.items, { to: '/planification', label: 'Planification', icon: IconSparkles }] }
        : section,
    ),
    ...(canWrite
      ? [
          {
            label: 'Collaboration',
            items: [{ to: '/notes', label: 'Notes internes', icon: IconMessageCircle, badge: nonLus }],
          },
        ]
      : []),
    ...(isAdmin
      ? [{ label: 'Administration', items: [{ to: '/utilisateurs', label: 'Utilisateurs', icon: IconShield }] }]
      : []),
  ]

  async function onLogout() {
    await logout()
    void navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell" data-sidebar={sidebarOuverte ? 'ouverte' : 'repliee'}>
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <span className="sidebar-brand-mark">E</span>
          <div>
            <div className="sidebar-brand-text">EpilobeAI</div>
            <div className="sidebar-brand-sub">Transport adapté</div>
          </div>
        </div>
        <nav className="sidebar-nav">
          {navSections.map((section) => (
            <div className="sidebar-section" key={section.label}>
              <div className="sidebar-section-label">{section.label}</div>
              {section.items.map(({ to, label, icon: Icon, end, badge }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={onLienCliqueMobile}
                  className={({ isActive }) => 'sidebar-link' + (isActive ? ' active' : '')}
                >
                  <Icon className="sidebar-link-icon" />
                  <span>{label}</span>
                  {badge > 0 && <span className="sidebar-link-badge">{badge > 9 ? '9+' : badge}</span>}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      {estMobile && sidebarOuverte && (
        <div className="sidebar-backdrop" role="presentation" onClick={() => setSidebarOuverte(false)} />
      )}

      <div className="app-main">
        <header className="app-navbar">
          <div className="app-navbar-left">
            <button
              type="button"
              className="sidebar-toggle"
              onClick={onBasculerSidebar}
              aria-label={sidebarOuverte ? 'Masquer le menu' : 'Afficher le menu'}
              aria-pressed={sidebarOuverte}
            >
              <IconSidebar width={18} height={18} />
            </button>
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
            <button
              type="button"
              className="theme-toggle"
              onClick={basculerTheme}
              aria-label={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode sombre'}
              title={theme === 'dark' ? 'Mode clair' : 'Mode sombre'}
            >
              {theme === 'dark' ? <IconSun width={18} height={18} /> : <IconMoon width={18} height={18} />}
            </button>
            <ProfileMenu />
            <button
              type="button"
              className="navbar-action navbar-logout"
              onClick={() => {
                // onLogout gere deja ses erreurs (logout() a son propre try/catch) : promesse
                // volontairement ignoree, un gestionnaire d'evenement ne peut pas etre awaite.
                void onLogout()
              }}
            >
              <IconLogout />
              <span>Déconnexion</span>
            </button>
          </div>
        </header>
        <main className="app-content">
          <Outlet />
        </main>
      </div>

      {canWrite && <AssistantBubble />}
    </div>
  )
}

export default Layout
