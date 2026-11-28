import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Globe,
  Inbox,
  ListTodo,
  Loader2,
  Percent,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react'
import { fetchExternalTodos } from '../services/externalApi'

const EXTERNAL_SAMPLE_LIMIT = 6

export default function AnalyticsPage({ tasks, onNavigate }) {
  const [externalTodos, setExternalTodos] = useState([])
  const [apiStatus, setApiStatus] = useState('loading') // 'loading' | 'success' | 'error'
  const [apiError, setApiError] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const abortControllerRef = useRef(null)

  const stats = useMemo(() => {
    const total = tasks.length
    const completed = tasks.filter(t => t.status === 'Done').length
    const inProgress = tasks.filter(t => t.status === 'In progress').length
    const todo = tasks.filter(t => t.status === 'To do').length
    const pending = total - completed
    const completionPct = total === 0 ? 0 : Math.round((completed / total) * 100)

    const high = tasks.filter(t => t.priority === 'High').length
    const medium = tasks.filter(t => t.priority === 'Medium').length
    const low = tasks.filter(t => t.priority === 'Low').length

    return {
      total,
      completed,
      inProgress,
      todo,
      pending,
      completionPct,
      high,
      medium,
      low,
    }
  }, [tasks])

  const loadExternalInsights = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    const controller = new AbortController()
    abortControllerRef.current = controller

    setApiStatus('loading')
    setApiError('')

    try {
      const todos = await fetchExternalTodos({
        limit: EXTERNAL_SAMPLE_LIMIT,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return
      setExternalTodos(todos)
      setApiStatus('success')
      setLastUpdated(new Date())
    } catch (error) {
      if (error.name === 'AbortError' && controller.signal.aborted) {
        return
      }
      setApiError(error.message || 'Unable to load external API data.')
      setApiStatus('error')
    }
  }, [])

  useEffect(() => {
    loadExternalInsights()
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [loadExternalInsights])

  const statusDistribution = [
    {
      label: 'Done',
      count: stats.completed,
      pct: stats.total ? Math.round((stats.completed / stats.total) * 100) : 0,
      colorClass: 'dist-done',
    },
    {
      label: 'In progress',
      count: stats.inProgress,
      pct: stats.total ? Math.round((stats.inProgress / stats.total) * 100) : 0,
      colorClass: 'dist-progress',
    },
    {
      label: 'To do',
      count: stats.todo,
      pct: stats.total ? Math.round((stats.todo / stats.total) * 100) : 0,
      colorClass: 'dist-todo',
    },
  ]

  const priorityDistribution = [
    { label: 'High', count: stats.high, colorClass: 'prio-bar-high' },
    { label: 'Medium', count: stats.medium, colorClass: 'prio-bar-medium' },
    { label: 'Low', count: stats.low, colorClass: 'prio-bar-low' },
  ]

  const ringRadius = 46
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - stats.completionPct / 100)

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="page-eyebrow">WORKSPACE ANALYTICS</div>
          <h1>
            Performance &amp; Insights <span>✦</span>
          </h1>
          <p>Live task metrics paired with safe, read-only external API insights.</p>
        </div>
        <button
          type="button"
          className="button-secondary analytics-nav-btn"
          onClick={() => onNavigate('tasks')}
        >
          Manage tasks <ArrowUpRight size={14} />
        </button>
      </div>

      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>Total tasks</span>
            <span className="stat-icon purple-bg">
              <ListTodo size={17} />
            </span>
          </div>
          <div className="stat-number">
            {stats.total}
            <span className="stat-change">Live count</span>
          </div>
          <div className="stat-foot">All workspace records</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Completed tasks</span>
            <span className="stat-icon green-bg">
              <CheckCircle2 size={17} />
            </span>
          </div>
          <div className="stat-number">
            {stats.completed}
            <span className="stat-change">Done</span>
          </div>
          <div className="stat-foot">Tasks marked complete</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Pending tasks</span>
            <span className="stat-icon orange-bg">
              <Clock size={17} />
            </span>
          </div>
          <div className="stat-number">
            {stats.pending}
            <span className="stat-caption">
              {stats.inProgress} in progress · {stats.todo} to do
            </span>
          </div>
          <div className="stat-foot">Remaining open work</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Completion rate</span>
            <span className="stat-icon blue-bg">
              <Percent size={17} />
            </span>
          </div>
          <div className="stat-number">
            {stats.completionPct}%
            <span className="stat-caption">of {stats.total} tasks</span>
          </div>
          <div className="stat-foot">Updates automatically</div>
        </div>
      </section>

      <section className="analytics-grid">
        <div className="analytics-card">
          <div className="section-kicker">COMPLETION PROGRESS</div>
          <h2>Overall task progress</h2>
          <p className="analytics-subcopy">
            Real-time completion ratio across your local workspace tasks.
          </p>

          <div className="progress-ring-wrap">
            <svg className="progress-ring" viewBox="0 0 120 120" aria-label={`Completion ${stats.completionPct}%`}>
              <circle className="progress-ring-track" cx="60" cy="60" r={ringRadius} />
              <circle
                className="progress-ring-fill"
                cx="60"
                cy="60"
                r={ringRadius}
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
              <text x="60" y="57" textAnchor="middle" className="ring-value">
                {stats.completionPct}%
              </text>
              <text x="60" y="73" textAnchor="middle" className="ring-label">
                Complete
              </text>
            </svg>

            <div className="progress-details">
              <div className="progress-detail-row">
                <span>Completed</span>
                <strong>
                  {stats.completed} / {stats.total}
                </strong>
              </div>
              <div className="linear-progress-track">
                <div
                  className="linear-progress-fill"
                  style={{ width: `${stats.completionPct}%` }}
                />
              </div>
              <div className="progress-meta-pills">
                <span className="mini-badge green">{stats.completed} Done</span>
                <span className="mini-badge blue">{stats.inProgress} In progress</span>
                <span className="mini-badge slate">{stats.todo} To do</span>
              </div>
            </div>
          </div>
        </div>

        <div className="analytics-card">
          <div className="section-kicker">STATUS &amp; PRIORITY</div>
          <h2>Task distribution</h2>
          <p className="analytics-subcopy">
            Breakdown by workflow status and task priority level.
          </p>

          <div className="stacked-bar" aria-label="Task status distribution bar">
            {stats.total === 0 ? (
              <div className="stacked-segment dist-empty" style={{ width: '100%' }} />
            ) : (
              statusDistribution.map(
                item =>
                  item.count > 0 && (
                    <div
                      key={item.label}
                      className={`stacked-segment ${item.colorClass}`}
                      style={{ width: `${(item.count / stats.total) * 100}%` }}
                      title={`${item.label}: ${item.count} (${item.pct}%)`}
                    />
                  )
              )
            )}
          </div>

          <div className="distribution-list">
            {statusDistribution.map(item => (
              <div key={item.label} className="distribution-row">
                <div className="distribution-label">
                  <span className={`dist-dot ${item.colorClass}`} />
                  <span>{item.label}</span>
                </div>
                <div className="distribution-bar-track">
                  <div
                    className={`distribution-bar-fill ${item.colorClass}`}
                    style={{ width: `${item.pct}%` }}
                  />
                </div>
                <div className="distribution-value">
                  <strong>{item.count}</strong>
                  <span>{item.pct}%</span>
                </div>
              </div>
            ))}
          </div>

          <div className="priority-breakdown">
            <span className="priority-breakdown-title">By priority:</span>
            {priorityDistribution.map(item => (
              <span key={item.label} className={`prio-chip ${item.colorClass}`}>
                {item.label}: <strong>{item.count}</strong>
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="tasks-section external-insights-section">
        <div className="section-heading">
          <div>
            <div className="section-kicker">SAFE EXTERNAL API INTEGRATION</div>
            <h2>External API Insights</h2>
            <p>
              Sample todos fetched from JSONPlaceholder using Fetch, AbortController timeout, and Zod validation.
            </p>
          </div>
          <button
            type="button"
            className="button-secondary"
            onClick={loadExternalInsights}
            disabled={apiStatus === 'loading'}
          >
            <RefreshCw size={14} className={apiStatus === 'loading' ? 'spin-icon' : ''} />
            {apiStatus === 'loading' ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="external-isolation-note">
          <ShieldCheck size={14} />
          <span>
            External sample records are read-only and strictly isolated from your workspace tasks.
          </span>
          {lastUpdated && apiStatus === 'success' && (
            <small>
              Updated {lastUpdated.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </small>
          )}
        </div>

        {apiStatus === 'loading' && (
          <div className="api-state-box">
            <Loader2 size={22} className="spin-icon api-loader-icon" />
            <strong>Loading external insights...</strong>
            <p>Fetching and validating sample records from JSONPlaceholder.</p>
          </div>
        )}

        {apiStatus === 'error' && (
          <div className="api-state-box api-state-error" role="alert">
            <div className="api-error-icon">
              <AlertTriangle size={20} />
            </div>
            <strong>Unable to fetch external API data</strong>
            <p>{apiError}</p>
            <button type="button" className="button-primary" onClick={loadExternalInsights}>
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        )}

        {apiStatus === 'success' && externalTodos.length === 0 && (
          <div className="api-state-box">
            <div className="empty-icon">
              <Inbox size={20} />
            </div>
            <strong>No valid external todos returned</strong>
            <p>The API responded without any matching todo records.</p>
            <button type="button" className="button-secondary" onClick={loadExternalInsights}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
        )}

        {apiStatus === 'success' && externalTodos.length > 0 && (
          <div className="external-todos-grid">
            {externalTodos.map(todo => (
              <article key={todo.id} className="external-todo-card">
                <div className="external-todo-top">
                  <span className="external-user-badge">
                    <User size={12} /> User #{todo.userId}
                  </span>
                  <span
                    className={`status-pill ${todo.completed ? 'status-done' : 'status-progress'}`}
                  >
                    {todo.completed ? 'Completed' : 'Pending'}
                  </span>
                </div>
                <h3 className="external-todo-title">{todo.title}</h3>
                <div className="external-todo-foot">
                  <Globe size={12} /> Record #{todo.id}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
