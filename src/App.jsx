import { useEffect, useMemo, useState } from 'react'
import { Bell, Search, Plus, Menu, ChevronDown, ArrowUpRight, CheckCircle2, CircleDashed, ListTodo, Users, Sparkles, Filter, X } from 'lucide-react'
import Sidebar from './components/Sidebar'
import SystemBanner from './components/SystemBanner'
import TaskCard from './components/TaskCard'
import TaskForm from './components/TaskForm'
import { initialTasks } from './data/initialTasks'

const loadTasks = () => {
  try { const saved = localStorage.getItem('pulseworks-tasks'); return saved ? JSON.parse(saved) : initialTasks }
  catch { return initialTasks }
}
export default function App() {
  const [tasks, setTasks] = useState(loadTasks)
  const [showForm, setShowForm] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [filter, setFilter] = useState('All tasks')
  const [search, setSearch] = useState('')
  const [toast, setToast] = useState('')
  useEffect(() => { localStorage.setItem('pulseworks-tasks', JSON.stringify(tasks)) }, [tasks])
  useEffect(() => {
    const handler = e => { setFilter(e.detail === 'My tasks' ? 'All tasks' : 'All tasks'); setToast(`${e.detail} view is part of the workspace starter.`); setTimeout(() => setToast(''), 2600) }
    window.addEventListener('pulse-nav', handler)
    return () => window.removeEventListener('pulse-nav', handler)
  }, [])
  const counts = useMemo(() => ({ total: tasks.length, progress: tasks.filter(t => t.status === 'In progress').length, done: tasks.filter(t => t.status === 'Done').length }), [tasks])
  const visibleTasks = tasks.filter(task => {
    const matchesSearch = `${task.title} ${task.description} ${task.assignee}`.toLowerCase().includes(search.toLowerCase())
    const matchesFilter = filter === 'All tasks' || task.status === filter
    return matchesSearch && matchesFilter
  })
  const createTask = data => {
    const initials = data.assignee.split('@')[0].split(/[._-]/).map(s => s[0]).join('').slice(0,2).toUpperCase()
    setTasks(current => [{ ...data, id: Date.now(), initials, color: 'violet' }, ...current])
    setShowForm(false); setToast('Task created successfully'); setTimeout(() => setToast(''), 2600)
  }
  const toggleTask = id => setTasks(current => current.map(t => t.id === id ? { ...t, status: t.status === 'Done' ? 'To do' : 'Done' } : t))
  const deleteTask = id => { setTasks(current => current.filter(t => t.id !== id)); setToast('Task removed'); setTimeout(() => setToast(''), 2600) }
  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      {sidebarOpen && <button className="mobile-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close menu" />}
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20} /></button><span className="breadcrumb-muted">Workspace</span><span className="breadcrumb-slash">/</span><strong>Overview</strong></div>
          <div className="topbar-right"><div className="top-search"><Search size={16} /><input placeholder="Search anything..." value={search} onChange={e => setSearch(e.target.value)} /><kbd>⌘ K</kbd></div><button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button><div className="top-divider" /><button className="profile-button"><span className="avatar avatar-profile">TS</span><span className="profile-copy"><strong>Tarunika S</strong><small>Workspace admin</small></span><ChevronDown size={15} /></button></div>
        </header>
        <div className="page-content">
          <div className="welcome-row"><div><div className="page-eyebrow">FRIDAY, NOVEMBER 27, 2026</div><h1>Good morning, Tarunika <span>✦</span></h1><p>Here's what's happening across your workspace today.</p></div><button className="button-primary create-top" onClick={() => setShowForm(true)}><Plus size={17} /> Create task</button></div>
          <SystemBanner />
          <section className="stats-grid">
            <div className="stat-card"><div className="stat-top"><span>Total tasks</span><span className="stat-icon purple-bg"><ListTodo size={17} /></span></div><div className="stat-number">{counts.total}<span className="stat-change">+2 this week</span></div><div className="stat-foot">Across your workspace <ArrowUpRight size={13} /></div></div>
            <div className="stat-card"><div className="stat-top"><span>In progress</span><span className="stat-icon blue-bg"><CircleDashed size={17} /></span></div><div className="stat-number">{counts.progress}<span className="stat-caption">active right now</span></div><div className="stat-foot">Keep the momentum going</div></div>
            <div className="stat-card"><div className="stat-top"><span>Completed</span><span className="stat-icon green-bg"><CheckCircle2 size={17} /></span></div><div className="stat-number">{counts.done}<span className="stat-change">Great work!</span></div><div className="stat-foot">Tasks checked off <ArrowUpRight size={13} /></div></div>
            <div className="stat-card"><div className="stat-top"><span>Team members</span><span className="stat-icon orange-bg"><Users size={17} /></span></div><div className="stat-number">08<span className="stat-caption">working together</span></div><div className="avatar-stack"><span className="avatar avatar-violet">AC</span><span className="avatar avatar-orange">MK</span><span className="avatar avatar-blue">SJ</span><span className="avatar avatar-green">+5</span></div></div>
          </section>
          <section className="tasks-section">
            <div className="section-heading"><div><div className="section-kicker">STAY ON TRACK</div><h2>Tasks overview</h2><p>Keep an eye on the work that matters.</p></div><button className="button-secondary filter-button" onClick={() => setFilter(filter === 'All tasks' ? 'To do' : 'All tasks')}><Filter size={15} /> {filter === 'All tasks' ? 'Filter' : filter} <ChevronDown size={14} /></button></div>
            <div className="task-toolbar"><div className="task-tabs">{['All tasks', 'To do', 'In progress', 'Done'].map(tab => <button key={tab} className={filter === tab ? 'selected' : ''} onClick={() => setFilter(tab)}>{tab}<span>{tab === 'All tasks' ? tasks.length : tasks.filter(t => t.status === tab).length}</span></button>)}</div><button className="text-action" onClick={() => setShowForm(true)}> <Plus size={15} /> Add task</button></div>
            <div className="task-list">{visibleTasks.length ? visibleTasks.map(task => <TaskCard key={task.id} task={task} onToggle={toggleTask} onDelete={deleteTask} />) : <div className="empty-state"><div className="empty-icon"><Search size={20} /></div><strong>No tasks found</strong><p>Try a different search or create a new task.</p><button className="button-primary" onClick={() => setShowForm(true)}><Plus size={15} /> Create task</button></div>}</div>
            <div className="list-footer"><span>Showing {visibleTasks.length} of {tasks.length} tasks</span><span><span className="footer-dot" /> All changes saved</span></div>
          </section>
          <footer className="page-footer"><span>© 2026 PulseWorks AI</span><span><Sparkles size={13} /> Built for teams that move work forward.</span></footer>
        </div>
      </main>
      {showForm && <TaskForm onClose={() => setShowForm(false)} onCreate={createTask} />}
      {toast && <div className="toast"><CheckCircle2 size={17} />{toast}<button onClick={() => setToast('')}><X size={14} /></button></div>}
    </div>
  )
}
