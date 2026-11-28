import { CalendarDays, Check, Circle, Trash2 } from 'lucide-react'

const priorityClass = { High: 'priority-high', Medium: 'priority-medium', Low: 'priority-low' }
const statusClass = { 'To do': 'status-todo', 'In progress': 'status-progress', Done: 'status-done' }

export default function TaskCard({ task, onToggle, onDelete, compact = false }) {
  const due = new Date(`${task.dueDate}T00:00:00`)
  const dueLabel = Number.isNaN(due.getTime())
    ? task.dueDate
    : due.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

  return (
    <article
      className={`task-card ${task.status === 'Done' ? 'task-complete' : ''} ${
        compact ? 'task-compact' : ''
      }`}
    >
      <button
        type="button"
        className={`task-check ${task.status === 'Done' ? 'checked' : ''}`}
        onClick={() => onToggle(task.id)}
        aria-label="Toggle task completion"
      >
        {task.status === 'Done' ? <Check size={13} /> : <Circle size={17} />}
      </button>
      <div className="task-main">
        <div className="task-title-row">
          <h3>{task.title}</h3>
          <button
            type="button"
            className="more-button"
            title="Delete task"
            aria-label={`Delete task ${task.title}`}
            onClick={() => onDelete(task.id)}
          >
            <Trash2 size={15} />
          </button>
        </div>
        {task.description && !compact && <p className="task-description">{task.description}</p>}
        <div className="task-meta">
          <span className={`priority-pill ${priorityClass[task.priority]}`}>
            <i />
            {task.priority}
          </span>
          <span className={`status-pill ${statusClass[task.status]}`}>{task.status}</span>
          <span className="due-meta">
            <CalendarDays size={13} /> {dueLabel}
          </span>
          <span className="assignee">
            <span className={`avatar avatar-${task.color || 'violet'}`}>
              {task.initials || task.assignee.slice(0, 2).toUpperCase()}
            </span>
            <span className="assignee-email">{task.assignee}</span>
          </span>
        </div>
      </div>
    </article>
  )
}
