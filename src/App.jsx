import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  Menu,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import Sidebar from './components/Sidebar'
import TaskForm from './components/TaskForm'
import { initialTasks } from './data/initialTasks'
import AnalyticsPage from './pages/AnalyticsPage'
import SettingsPage from './pages/SettingsPage'
import TasksPage from './pages/TasksPage'
import { DEFAULT_SETTINGS, settingsSchema } from './validation/settingsSchema'

const TASKS_STORAGE_KEY = 'pulseworks-tasks'
const SETTINGS_STORAGE_KEY = 'pulseworks-settings'
const VALID_PAGES = ['tasks', 'analytics', 'settings']

const PAGE_LABELS = {
  tasks: 'Tasks',
  analytics: 'Analytics',
  settings: 'Settings',
}

const getInitialPage = () => {
  const hash = window.location.hash.replace('#', '').toLowerCase()
  return VALID_PAGES.includes(hash) ? hash : 'tasks'
}

const loadTasks = () => {
  try {
    const saved = localStorage.getItem(TASKS_STORAGE_KEY)
    if (!saved) return initialTasks
    const parsed = JSON.parse(saved)
    return Array.isArray(parsed) ? parsed : initialTasks
  } catch {
    return initialTasks
  }
}

const loadSettings = () => {
  try {
    const saved = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!saved) return DEFAULT_SETTINGS
    const parsed = JSON.parse(saved)
    const validated = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...parsed })
    return validated.success ? validated.data : DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}

const getInitials = name => {
  const parts = (name || 'TS').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'TS'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export default function App() {
  const [activePage, setActivePage] = useState(getInitialPage)
  const [tasks, setTasks] = useState(loadTasks)
  const [settings, setSettings] = useState(loadSettings)
  const [showForm, setShowForm] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [filter, setFilter] = useState('All tasks')
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')

  const searchInputRef = useRef(null)
  const toastTimerRef = useRef(null)

  const showToast = useCallback(message => {
    setToast(message)
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(''), 2800)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(TASKS_STORAGE_KEY, JSON.stringify(tasks))
  }, [tasks])

  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    document.documentElement.dataset.theme = settings.theme
  }, [settings])

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '').toLowerCase()
      if (VALID_PAGES.includes(hash)) {
        setActivePage(hash)
      }
    }
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  useEffect(() => {
    const handleKeyDown = event => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const navigate = useCallback(page => {
    if (!VALID_PAGES.includes(page)) return
    setActivePage(page)
    if (window.location.hash !== `#${page}`) {
      window.location.hash = page
    }
  }, [])

  const createTask = data => {
    const initials = data.assignee
      .split('@')[0]
      .split(/[._-]/)
      .filter(Boolean)
      .map(s => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
    setTasks(current => [{ ...data, id: Date.now(), initials: initials || 'PW', color: 'violet' }, ...current])
    setShowForm(false)
    showToast('Task created successfully')
  }

  const toggleTask = id => {
    setTasks(current =>
      current.map(t => (t.id === id ? { ...t, status: t.status === 'Done' ? 'To do' : 'Done' } : t))
    )
  }

  const deleteTask = id => {
    setTasks(current => current.filter(t => t.id !== id))
    showToast('Task removed')
  }

  const saveSettings = nextSettings => {
    setSettings(nextSettings)
    showToast('Settings saved successfully')
  }

  const profileInitials = useMemo(() => getInitials(settings.displayName), [settings.displayName])

  const handleTopSearchChange = value => {
    setSearch(value)
    if (activePage !== 'tasks' && value.trim().length > 0) {
      navigate('tasks')
    }
  }

  return (
    <div className={`app-shell ${settings.theme === 'dark' ? 'theme-dark' : ''}`}>
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activePage={activePage}
        onNavigate={navigate}
        taskCount={tasks.length}
        onShowHelp={() => showToast('PulseWorks AI Workspace · Tasks, Analytics & Settings')}
      />
      {sidebarOpen && (
        <button
          type="button"
          className="mobile-scrim"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close menu"
        />
      )}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="icon-button mobile-menu"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <span className="breadcrumb-muted">Workspace</span>
            <span className="breadcrumb-slash">/</span>
            <strong>{PAGE_LABELS[activePage]}</strong>
          </div>
          <div className="topbar-right">
            <div className="top-search">
              <Search size={16} />
              <input
                ref={searchInputRef}
                placeholder="Search tasks..."
                value={search}
                onChange={e => handleTopSearchChange(e.target.value)}
                aria-label="Search workspace tasks"
              />
              <kbd>⌘ K</kbd>
            </div>
            <button
              type="button"
              className="icon-button notification-button"
              aria-label="Notification preferences"
              onClick={() =>
                showToast(
                  settings.emailNotifications
                    ? 'Email notification preference is enabled'
                    : 'Email notification preference is disabled'
                )
              }
            >
              <Bell size={18} />
              {settings.emailNotifications && <i />}
            </button>
            <div className="top-divider" />
            <button
              type="button"
              className="profile-button"
              onClick={() => navigate('settings')}
              title="Open profile settings"
            >
              <span className="avatar avatar-profile">{profileInitials}</span>
              <span className="profile-copy">
                <strong>{settings.displayName}</strong>
                <small>{settings.email}</small>
              </span>
              <ChevronDown size={15} />
            </button>
          </div>
        </header>

        <div className="page-content" key={activePage}>
          {activePage === 'tasks' && (
            <TasksPage
              tasks={tasks}
              filter={filter}
              onFilterChange={setFilter}
              search={search}
              onSearchChange={setSearch}
              onOpenForm={() => setShowForm(true)}
              onToggleTask={toggleTask}
              onDeleteTask={deleteTask}
              displayName={settings.displayName}
              compactView={settings.compactView}
            />
          )}

          {activePage === 'analytics' && (
            <AnalyticsPage tasks={tasks} onNavigate={navigate} />
          )}

          {activePage === 'settings' && (
            <SettingsPage settings={settings} onSaveSettings={saveSettings} />
          )}

          <footer className="page-footer">
            <span>© 2026 PulseWorks AI</span>
            <span>
              <Sparkles size={13} /> Built for teams that move work forward.
            </span>
          </footer>
        </div>
      </main>

      {showForm && <TaskForm onClose={() => setShowForm(false)} onCreate={createTask} />}

      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {toast}
          <button type="button" onClick={() => setToast('')} aria-label="Dismiss notification">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
