import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  ChevronDown,
  LogOut,
  Menu,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import socket from './services/socket'
import Sidebar from './components/Sidebar'
import TaskForm from './components/TaskForm'
import AnalyticsPage from './pages/AnalyticsPage'
import ChatPage from './pages/ChatPage'
import SettingsPage from './pages/SettingsPage'
import TasksPage from './pages/TasksPage'
import { DEFAULT_SETTINGS, settingsSchema } from './validation/settingsSchema'
import AuthPage from './pages/AuthPage'
import { getCurrentUser, logoutUser } from './services/auth'
import { getTasks, createTask as createTaskApi, updateTask, deleteTask as deleteTaskApi } from './services/task'
import { getActivities } from './services/activity'
import { getWorkspaceDocuments } from './services/document'
import { getOrCreateWorkspace } from './services/workspace'

const SETTINGS_STORAGE_KEY = 'pulseworks-settings'
const VALID_PAGES = ['tasks', 'chat', 'analytics', 'settings']

const PAGE_LABELS = {
  tasks: 'Tasks',
  chat: '1-to-1 Chat',
  analytics: 'Analytics',
  settings: 'Settings',
}

const getInitialPage = () => {
  const hash = window.location.hash.replace('#', '').toLowerCase()
  return VALID_PAGES.includes(hash) ? hash : 'tasks'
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
  const [workspace, setWorkspace] = useState(null)
  const [tasks, setTasks] = useState([])
  const [documents, setDocuments] = useState([])
  const [activities, setActivities] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [showNotifications, setShowNotifications] = useState(false)
  const [settings, setSettings] = useState(loadSettings)
  const [showForm, setShowForm] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [filter, setFilter] = useState('All tasks')
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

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

  // Connect Socket.io only for authenticated users
  useEffect(() => {
    if (!user) return

    socket.connect()

    const handleConnect = () => {
      console.log('PulseWorks Socket connected:', socket.id)
    }

    const handleConnectError = error => {
      console.error('Socket connection failed:', error.message)
    }

    const handleNewActivity = activity => {
      setUnreadCount(current => current + 1)
      setActivities(current => {
        if (current.some(item => item._id === activity._id)) {
          return current
        }

        return [activity, ...current]
      })

      showToast(activity.description || 'New workspace activity')
    }

    socket.on('connect', handleConnect)
    socket.on('connect_error', handleConnectError)
    socket.on('activity:new', handleNewActivity)

    return () => {
      socket.off('connect', handleConnect)
      socket.off('connect_error', handleConnectError)
      socket.off('activity:new', handleNewActivity)
      socket.disconnect()
    }
  }, [user, showToast])

  // Check existing per-tab authentication
  useEffect(() => {
    const checkAuthentication = async () => {
      try {
        const result = await getCurrentUser()
        setUser(result.data)

        setSettings(current => ({
          ...current,
          displayName: result.data.name,
          email: result.data.email,
        }))
      } catch {
        setUser(null)
      } finally {
        setAuthLoading(false)
      }
    }

    checkAuthentication()
  }, [])

  // Ensure workspace exists, then load workspace activities, tasks, and documents
  useEffect(() => {
    if (!user) return

    let cancelled = false

    const loadWorkspaceData = async () => {
      try {
        const activeWorkspace = await getOrCreateWorkspace()
        if (cancelled) return
        setWorkspace(activeWorkspace)

        const [activitiesResult, tasksResult, docsResult] = await Promise.allSettled([
          getActivities(),
          getTasks(),
          getWorkspaceDocuments(),
        ])

        if (cancelled) return

        if (activitiesResult.status === 'fulfilled') {
          setActivities(activitiesResult.value)
        } else {
          showToast(activitiesResult.reason?.message || 'Failed to load activities')
        }

        if (tasksResult.status === 'fulfilled') {
          const formattedTasks = tasksResult.value.map(task => ({
            ...task,
            id: task._id,
            initials: (task.assignee || 'PW').split('@')[0].slice(0, 2).toUpperCase(),
            color: 'violet',
          }))
          setTasks(formattedTasks)
        } else {
          showToast(tasksResult.reason?.message || 'Failed to load tasks')
        }

        if (docsResult.status === 'fulfilled') {
          setDocuments(docsResult.value)
        } else {
          showToast(docsResult.reason?.message || 'Failed to load documents')
        }
      } catch (error) {
        if (!cancelled) {
          showToast(error.message || 'Failed to load workspace')
        }
      }
    }

    loadWorkspaceData()

    return () => {
      cancelled = true
    }
  }, [user, showToast])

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

  // Logout current tab user
  const handleLogout = async () => {
    try {
      await logoutUser()
      socket.disconnect()
      setUser(null)
      setWorkspace(null)
      setTasks([])
      setDocuments([])
      setActivities([])
      setShowForm(false)
      showToast('Logged out from this tab')
    } catch (error) {
      socket.disconnect()
      setUser(null)
      showToast(error.message || 'Logged out from this tab')
    }
  }

  const navigate = useCallback(page => {
    if (!VALID_PAGES.includes(page)) return
    setActivePage(page)
    if (window.location.hash !== `#${page}`) {
      window.location.hash = page
    }
  }, [])

  const createTask = async data => {
    try {
      if (!workspace) {
        const activeWorkspace = await getOrCreateWorkspace()
        setWorkspace(activeWorkspace)
      }

      const task = await createTaskApi(data)

      const formattedTask = {
        ...task,
        id: task._id,
        initials: (task.assignee || 'PW').split('@')[0].slice(0, 2).toUpperCase(),
        color: 'violet'
      }

      setTasks(current => [formattedTask, ...current])
      setShowForm(false)
      showToast('Task created successfully')
      return true
    } catch (error) {
      showToast(error.message || 'Failed to create task')
      return false
    }
  }

  const toggleTask = async id => {
    const currentTask = tasks.find(task => task.id === id)
    if (!currentTask) return

    const nextStatus = currentTask.status === 'Done' ? 'To do' : 'Done'

    try {
      const updatedTask = await updateTask(id, {
        status: nextStatus
      })

      setTasks(current =>
        current.map(task =>
          task.id === id
            ? { ...task, ...updatedTask, id: updatedTask._id }
            : task
        )
      )

      showToast('Task status updated successfully')
    } catch (error) {
      showToast(error.message || 'Failed to update task')
    }
  }

  const deleteTask = async id => {
    try {
      await deleteTaskApi(id)

      setTasks(current => current.filter(task => task.id !== id))
      setDocuments(current => current.filter(doc => doc.task !== id))
      showToast('Task removed successfully')
    } catch (error) {
      showToast(error.message || 'Failed to delete task')
    }
  }

  const saveSettings = nextSettings => {
    setSettings(nextSettings)
    showToast('Settings saved successfully')
  }

  const activeName = user?.name || settings.displayName
  const activeEmail = user?.email || settings.email
  const profileInitials = useMemo(() => getInitials(activeName), [activeName])

  const handleTopSearchChange = value => {
    setSearch(value)
    if (activePage !== 'tasks' && value.trim().length > 0) {
      navigate('tasks')
    }
  }

  // Allow direct access to 1-to-1 Chat via #chat without login
  if (!user && activePage === 'chat') {
    return (
      <>
        <ChatPage
          standalone
          currentUser={null}
          settings={settings}
          onOpenAuth={() => navigate('tasks')}
          onShowToast={showToast}
        />
        {toast && (
          <div className="toast" role="status">
            <CheckCircle2 size={17} />
            {toast}
            <button type="button" onClick={() => setToast('')} aria-label="Dismiss notification">
              <X size={14} />
            </button>
          </div>
        )}
      </>
    )
  }

  // Show loading while checking authentication
  if (authLoading) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h2>Loading PulseWorks...</h2>
          <p>Checking your authentication</p>
        </div>
      </div>
    )
  }

  // Show login page when user is not authenticated
  if (!user) {
    return (
      <AuthPage
        onLogin={nextUser => {
          setUser(nextUser)
          setSettings(current => ({
            ...current,
            displayName: nextUser.name,
            email: nextUser.email,
          }))
        }}
        onOpenChat={() => navigate('chat')}
      />
    )
  }

  return (
    <div className={`app-shell ${settings.theme === 'dark' ? 'theme-dark' : ''}`}>
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        activePage={activePage}
        onNavigate={navigate}
        taskCount={tasks.length}
        onShowHelp={() => showToast('PulseWorks AI Workspace · Tasks, Chat, Analytics & Settings')}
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
            <div className="notification-wrapper">
              <button
                type="button"
                className="icon-button notification-button"
                aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
                aria-expanded={showNotifications}
                onClick={() => {
                  setShowNotifications(current => !current)
                  setUnreadCount(0)
                }}
              >
                <Bell size={18} />
                {unreadCount > 0 && (
                  <span className="notification-count">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="notification-panel">
                  <div className="notification-panel-header">
                    <strong>Notifications</strong>
                    <button
                      type="button"
                      onClick={() => setShowNotifications(false)}
                      aria-label="Close notifications"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {activities.length === 0 ? (
                    <p className="notification-empty">No workspace activity yet.</p>
                  ) : (
                    <div className="notification-list">
                      {activities.slice(0, 8).map(activity => (
                        <div className="notification-item" key={activity._id}>
                          <strong>{activity.user?.name || 'Workspace member'}</strong>
                          <p>{activity.description}</p>
                          <small>
                            {activity.createdAt
                              ? new Date(activity.createdAt).toLocaleString()
                              : ''}
                          </small>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="top-divider" />
            <button
              type="button"
              className="profile-button"
              onClick={() => navigate('settings')}
              title="Open profile settings"
            >
              <span className="avatar avatar-profile">{profileInitials}</span>
              <span className="profile-copy">
                <strong>{activeName}</strong>
                <small>{activeEmail}</small>
              </span>
              <ChevronDown size={15} />
            </button>
            <button
              type="button"
              className="icon-button"
              onClick={handleLogout}
              title="Logout / switch email on this tab"
              aria-label="Logout"
            >
              <LogOut size={17} />
            </button>
          </div>
        </header>

        <div className="page-content" key={activePage}>
          {activePage === 'tasks' && (
            <TasksPage
              tasks={tasks}
              documents={documents}
              onDocumentsChange={setDocuments}
              onShowToast={showToast}
              filter={filter}
              onFilterChange={setFilter}
              search={search}
              onSearchChange={setSearch}
              onOpenForm={() => setShowForm(true)}
              onToggleTask={toggleTask}
              onDeleteTask={deleteTask}
              displayName={activeName}
              compactView={settings.compactView}
            />
          )}

          {activePage === 'chat' && (
            <ChatPage
              currentUser={user}
              settings={settings}
              onShowToast={showToast}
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
