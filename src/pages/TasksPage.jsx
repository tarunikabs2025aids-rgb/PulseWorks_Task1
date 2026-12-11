import { useMemo, useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Filter,
  ListTodo,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react'
import DocumentQuestionPanel from '../components/DocumentQuestionPanel'
import SystemBanner from '../components/SystemBanner'
import TaskCard from '../components/TaskCard'

const STATUS_TABS = ['All tasks', 'To do', 'In progress', 'Done']

export default function TasksPage({
  tasks,
  documents = [],
  onDocumentsChange,
  onShowToast,
  filter,
  onFilterChange,
  search,
  onSearchChange,
  onOpenForm,
  onToggleTask,
  onDeleteTask,
  displayName,
  compactView,
}) {
  const [selectedDocTaskId, setSelectedDocTaskId] = useState('')

  const docCountByTask = useMemo(() => {
    const map = {}
    for (const doc of documents) {
      map[doc.task] = (map[doc.task] || 0) + 1
    }
    return map
  }, [documents])

  const handleOpenTaskDocs = (taskId) => {
    setSelectedDocTaskId(taskId)
    document
      .getElementById('document-qa-panel')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
  const firstName = useMemo(() => {
    const trimmed = (displayName || 'Tarunika').trim()
    return trimmed.split(/\s+/)[0] || 'Tarunika'
  }, [displayName])

  const counts = useMemo(
    () => ({
      total: tasks.length,
      progress: tasks.filter(t => t.status === 'In progress').length,
      done: tasks.filter(t => t.status === 'Done').length,
    }),
    [tasks]
  )

  const visibleTasks = useMemo(
    () =>
      tasks.filter(task => {
        const matchesSearch = `${task.title} ${task.description} ${task.assignee}`
          .toLowerCase()
          .includes(search.toLowerCase())
        const matchesFilter = filter === 'All tasks' || task.status === filter
        return matchesSearch && matchesFilter
      }),
    [tasks, search, filter]
  )

  const cycleFilter = () => {
    const currentIndex = STATUS_TABS.indexOf(filter)
    const nextIndex = (currentIndex + 1) % STATUS_TABS.length
    onFilterChange(STATUS_TABS[nextIndex])
  }

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="page-eyebrow">WORKSPACE TASKS</div>
          <h1>
            Good morning, {firstName} <span>✦</span>
          </h1>
          <p>Here&apos;s what&apos;s happening across your workspace today.</p>
        </div>
        <button className="button-primary create-top" onClick={onOpenForm}>
          <Plus size={17} /> Create task
        </button>
      </div>

      <SystemBanner />

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Total tasks</span>
            <span className="stat-icon purple-bg">
              <ListTodo size={17} />
            </span>
          </div>
          <div className="stat-number">
            {counts.total}
            <span className="stat-change">Active list</span>
          </div>
          <div className="stat-foot">
            Across your workspace <ArrowUpRight size={13} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>In progress</span>
            <span className="stat-icon blue-bg">
              <CircleDashed size={17} />
            </span>
          </div>
          <div className="stat-number">
            {counts.progress}
            <span className="stat-caption">active right now</span>
          </div>
          <div className="stat-foot">Keep the momentum going</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Completed</span>
            <span className="stat-icon green-bg">
              <CheckCircle2 size={17} />
            </span>
          </div>
          <div className="stat-number">
            {counts.done}
            <span className="stat-change">Great work!</span>
          </div>
          <div className="stat-foot">
            Tasks checked off <ArrowUpRight size={13} />
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Team members</span>
            <span className="stat-icon orange-bg">
              <Users size={17} />
            </span>
          </div>
          <div className="stat-number">
            08<span className="stat-caption">working together</span>
          </div>
          <div className="avatar-stack">
            <span className="avatar avatar-violet">AC</span>
            <span className="avatar avatar-orange">MK</span>
            <span className="avatar avatar-blue">SJ</span>
            <span className="avatar avatar-green">+5</span>
          </div>
        </div>
      </section>

      <section className="tasks-section">
        <div className="section-heading">
          <div>
            <div className="section-kicker">STAY ON TRACK</div>
            <h2>Tasks overview</h2>
            <p>Keep an eye on the work that matters.</p>
          </div>
          <div className="section-actions">
            <div className="inline-search">
              <Search size={14} />
              <input
                type="text"
                placeholder="Search tasks..."
                value={search}
                onChange={e => onSearchChange(e.target.value)}
                aria-label="Search tasks"
              />
              {search && (
                <button
                  type="button"
                  className="clear-search-btn"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <button
              type="button"
              className="button-secondary filter-button"
              onClick={cycleFilter}
              title="Cycle status filter"
            >
              <Filter size={15} /> {filter === 'All tasks' ? 'Filter' : filter}{' '}
              <ChevronDown size={14} />
            </button>
          </div>
        </div>

        <div className="task-toolbar">
          <div className="task-tabs">
            {STATUS_TABS.map(tab => (
              <button
                key={tab}
                type="button"
                className={filter === tab ? 'selected' : ''}
                onClick={() => onFilterChange(tab)}
              >
                {tab}
                <span>
                  {tab === 'All tasks'
                    ? tasks.length
                    : tasks.filter(t => t.status === tab).length}
                </span>
              </button>
            ))}
          </div>
          <button type="button" className="text-action" onClick={onOpenForm}>
            <Plus size={15} /> Add task
          </button>
        </div>

        <div className="task-list">
          {visibleTasks.length ? (
            visibleTasks.map(task => (
              <TaskCard
                key={task.id}
                task={task}
                onToggle={onToggleTask}
                onDelete={onDeleteTask}
                onOpenDocs={handleOpenTaskDocs}
                documentCount={docCountByTask[task.id] || 0}
                compact={compactView}
              />
            ))
          ) : (
            <div className="empty-state">
              <div className="empty-icon">
                <Search size={20} />
              </div>
              <strong>No tasks found</strong>
              <p>Try a different search or create a new task.</p>
              <button type="button" className="button-primary" onClick={onOpenForm}>
                <Plus size={15} /> Create task
              </button>
            </div>
          )}
        </div>

        <div className="list-footer">
          <span>
            Showing {visibleTasks.length} of {tasks.length} tasks
            {compactView ? ' · Compact view' : ''}
          </span>
          <span>
            <span className="footer-dot" /> All changes saved
          </span>
        </div>
      </section>

      <DocumentQuestionPanel
        tasks={tasks}
        documents={documents}
        selectedTaskId={selectedDocTaskId}
        onSelectTaskId={setSelectedDocTaskId}
        onDocumentsChange={onDocumentsChange}
        onShowToast={onShowToast}
      />
    </>
  )
}
