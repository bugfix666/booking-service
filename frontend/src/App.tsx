import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import AdminRegister from './pages/AdminRegister'
import AdminDashboard from './pages/AdminDashboard'
import CalendarPage from './pages/CalendarPage'
import ClientCabinet from './pages/ClientCabinet'
import Icon from './components/Icon'

export default function App() {
  const location = useLocation()
  const isHome = location.pathname === '/'
  const isPublicCalendar = location.pathname.startsWith('/c/')
  const isWorkspace = location.pathname.startsWith('/admin/dashboard')
  const showHeaderActions = location.pathname === '/'
  const isFullScreenRoute = location.pathname === '/admin' || location.pathname === '/client'

  return (
    <div className={`app-root${isHome ? ' home-root' : ''}${isFullScreenRoute ? ' auth-root' : ''}${isPublicCalendar ? ' calendar-root' : ''}${isWorkspace ? ' workspace-root' : ''}`}>
      {!isFullScreenRoute && !isPublicCalendar && !isWorkspace && <header className="site-header">
        <div className="header-inner">
          <Link className="brand" to="/" aria-label="Ритм — главная">
            <span className="brand-mark"><Icon name="calendar-check" size={21} /></span>
            <span className="brand-text"><strong>ритм</strong><small>ОНЛАЙН-ЗАПИСЬ</small></span>
          </Link>

          <nav className="main-nav" aria-label="Основная навигация">
            <a href="/#features" className="nav-link">Возможности</a>
            <NavLink to="/admin" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>Для специалистов</NavLink>
            <NavLink to="/client" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>Мои записи</NavLink>
          </nav>

          {showHeaderActions && (
            <div className="header-actions">
              <Link className="button button-quiet header-login" to="/admin?mode=login">Войти</Link>
              <Link className="button button-primary header-cta" to="/admin">Создать расписание <Icon name="arrow-right" size={16} /></Link>
            </div>
          )}
        </div>
      </header>}

      <div className={`page-frame${isHome ? ' home-route-frame' : ''}${isPublicCalendar ? ' calendar-route-frame' : ''}${isWorkspace ? ' workspace-frame' : ''}${isFullScreenRoute ? ' auth-route-frame' : ''}`}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/admin" element={<AdminRegister key={location.search} />} />
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/c/:slug" element={<CalendarPage />} />
          <Route path="/client" element={<ClientCabinet />} />
          <Route path="*" element={
            <main className="empty-page">
              <span className="empty-icon"><Icon name="calendar" size={28} /></span>
              <p className="eyebrow">СТРАНИЦА НЕ НАЙДЕНА</p>
              <h1>Такой страницы нет</h1>
              <p className="muted">Возможно, ссылка устарела или была введена с ошибкой.</p>
              <Link className="button button-primary" to="/">На главную <Icon name="arrow-right" size={16} /></Link>
            </main>
          } />
        </Routes>
      </div>

      {!isHome && !isFullScreenRoute && !isPublicCalendar && !isWorkspace && <footer className="site-footer">
        <div className="footer-inner">
          <span>© {new Date().getFullYear()} Ритм</span>
          <span>Запись на встречи — без лишней переписки.</span>
          <Link to="/client">Мои записи <Icon name="arrow-up-right" size={13} /></Link>
        </div>
      </footer>}
    </div>
  )
}
