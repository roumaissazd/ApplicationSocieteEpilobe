import { Route, Routes } from 'react-router-dom'
import Layout from './layout/Layout'
import ProtectedRoute, { AdminRoute, CanWriteRoute } from './components/ProtectedRoute'
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import DashboardPage from './pages/DashboardPage'
import PlanningListPage from './pages/PlanningListPage'
import PlanningGererPage from './pages/PlanningGererPage'
import ChauffeursPage from './pages/ChauffeursPage'
import ClientsPage from './pages/ClientsPage'
import ContactsPage from './pages/ContactsPage'
import CoursesPage from './pages/CoursesPage'
import HistoriquePage from './pages/HistoriquePage'
import ContactPage from './pages/ContactPage'
import UsersPage from './pages/UsersPage'
import EditProfilePage from './pages/EditProfilePage'
import NotesPage from './pages/NotesPage'

function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/mot-de-passe-oublie" element={<ForgotPasswordPage />} />
      <Route path="/reinitialiser-mot-de-passe" element={<ResetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route path="/" element={<Layout />}>
          <Route index element={<DashboardPage />} />
          <Route path="planning" element={<PlanningListPage />} />
          <Route path="planning/:id" element={<PlanningGererPage />} />
          <Route path="chauffeurs" element={<ChauffeursPage />} />
          <Route path="clients" element={<ClientsPage />} />
          <Route path="contacts" element={<ContactsPage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="historique" element={<HistoriquePage />} />
          <Route path="contact" element={<ContactPage />} />
          <Route path="profil/modifier" element={<EditProfilePage />} />

          <Route element={<CanWriteRoute />}>
            <Route path="notes" element={<NotesPage />} />
          </Route>

          <Route element={<AdminRoute />}>
            <Route path="utilisateurs" element={<UsersPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  )
}

export default App
