
import {
  CalendarDays,
  BarChart3,
  ClipboardList,
  Layers,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Moon,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  Users,
  CalendarClock,
} from 'lucide-react'

import type { AppPage, UserRole } from '../types'

type Props = {
  page: AppPage
  role: UserRole
  onNavigate: (page: AppPage) => void
  darkMode: boolean
  onToggleTheme: () => void
  mobileOpen: boolean
  onClose: () => void
  onLogout: () => void
}

export default function Sidebar({
  page,
  role,
  onNavigate,
  darkMode,
  onToggleTheme,
  mobileOpen,
  onClose,
  onLogout,
}: Props) {
  const navigate = (target: AppPage) => {
    onNavigate(target)
    onClose()
  }

  return (
    <aside className={`sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="logo">
        <div className="logo-mark">T</div>
        <div className="logo-text">Taskly</div>
      </div>

      <nav className="nav">
        {role === 'admin' ? (
          <>
            <button
              className={`nav-item ${page === 'admin-dashboard' ? 'active' : ''}`}
              onClick={() => navigate('admin-dashboard')}
            >
              <LayoutDashboard size={19} />
              Overview
            </button>

            <button
              className={`nav-item ${page === 'admin-users' ? 'active' : ''}`}
              onClick={() => navigate('admin-users')}
            >
              <Users size={19} />
              Users
            </button>

            <button
              className={`nav-item ${page === 'admin-tasks' ? 'active' : ''}`}
              onClick={() => navigate('admin-tasks')}
            >
              <ClipboardList size={19} />
              All Tasks
            </button>

            <button
              className={`nav-item ${page === 'tasks' ? 'active' : ''}`}
              onClick={() => navigate('tasks')}
            >
              <ListTodo size={19} />
              My Tasks
            </button>
          </>
        ) : (
          <>
            <button
              className={`nav-item ${page === 'dashboard' ? 'active' : ''}`}
              onClick={() => navigate('dashboard')}
            >
              <LayoutDashboard size={19} />
              Dashboard
            </button>

            <button
              className={`nav-item ${page === 'tasks' ? 'active' : ''}`}
              onClick={() => navigate('tasks')}
            >
              <ListTodo size={19} />
              My Tasks
            </button>
          </>
        )}

        <div className="nav-divider" />

        <button
          className={`nav-item ${page === 'focus-timer' ? 'active' : ''}`}
          onClick={() => navigate('focus-timer')}
        >
          <Timer size={19} />
          Focus Timer
        </button>

        <button
          className={`nav-item ${page === 'calendar' ? 'active' : ''}`}
          onClick={() => navigate('calendar')}
        >
          <CalendarDays size={19} />
          Calendar
        </button>

        <button
          className={`nav-item ${page === 'reports' ? 'active' : ''}`}
          onClick={() => navigate('reports')}
        >
          <BarChart3 size={19} />
          Progress reports
        </button>

        <button
          className={`nav-item ${page === 'assistant' ? 'active' : ''}`}
          onClick={() => navigate('assistant')}
        >
          <Sparkles size={19} />
          Suggest tasks
        </button>

        <button
          className={`nav-item ${page === 'daily-planner' ? 'active' : ''}`}
          onClick={() => navigate('daily-planner')}
        >
          <CalendarClock size={19} />
          AI Daily Planner
        </button>

        <button
          className={`nav-item ${page === 'breakdown' ? 'active' : ''}`}
          onClick={() => { onNavigate('breakdown'); onClose() }}
        >
          <Layers size={19} />
          AI Breakdown
        </button>
        <button
          className={`nav-item ${page === 'progress-checker' ? 'active' : ''}`}
          onClick={() => navigate('progress-checker')}
        >
          <TrendingUp size={19} />
          AI Progress Tracker
        </button>
      </nav>

      <div className="sidebar-bottom">
        <button className="theme-toggle" onClick={onToggleTheme}>
          {darkMode ? <Sun size={18} /> : <Moon size={18} />}
          {darkMode ? 'Light mode' : 'Dark mode'}
        </button>

        <button className="logout-btn" onClick={onLogout}>
          <LogOut size={18} />
          Logout
        </button>
      </div>
    </aside>
  )
}
