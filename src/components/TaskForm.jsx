import { useState } from 'react'
import { X, Plus, CalendarDays } from 'lucide-react'
import { taskSchema } from '../validation/taskSchema'

const today = new Date().toISOString().slice(0, 10)
const empty = { title: '', description: '', priority: 'Medium', status: 'To do', dueDate: today, assignee: '' }

export default function TaskForm({ onClose, onCreate }) {
  const [values, setValues] = useState(empty)
  const [errors, setErrors] = useState({})
  const [attempted, setAttempted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const update = (key, value) => {
    setValues(current => ({ ...current, [key]: value }))
    if (errors[key]) setErrors(current => ({ ...current, [key]: undefined }))
  }
  const submit = async event => {
    event.preventDefault()
    if (submitting) return
    setAttempted(true)
    const result = taskSchema.safeParse(values)
    if (!result.success) {
      setErrors(result.error.flatten().fieldErrors)
      return
    }
    setSubmitting(true)
    try {
      const created = await onCreate(result.data)
      if (created !== false) {
        setValues(empty); setErrors({}); setAttempted(false)
      }
    } finally {
      setSubmitting(false)
    }
  }
  const error = key => errors[key]?.[0]
  return (
    <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <section className="task-modal" role="dialog" aria-modal="true" aria-labelledby="form-title">
        <div className="modal-heading"><div><span className="modal-kicker">TASK MANAGEMENT</span><h2 id="form-title">Create a task</h2><p>Give your team a clear next step.</p></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
        <form onSubmit={submit} noValidate>
          <label className="field-label">Task title <span>*</span><input autoFocus value={values.title} onChange={e => update('title', e.target.value)} placeholder="e.g. Prepare product launch" maxLength={80} aria-invalid={!!error('title')} />{error('title') && <small className="field-error">{error('title')}</small>}</label>
          <label className="field-label">Description <span className="optional">(optional)</span><textarea rows="3" value={values.description} onChange={e => update('description', e.target.value)} placeholder="Add a little context..." maxLength={300} /> <small className="field-hint">{values.description.length}/300 characters</small>{error('description') && <small className="field-error">{error('description')}</small>}</label>
          <div className="form-grid">
            <label className="field-label">Priority<select value={values.priority} onChange={e => update('priority', e.target.value)}><option>Low</option><option>Medium</option><option>High</option></select></label>
            <label className="field-label">Status<select value={values.status} onChange={e => update('status', e.target.value)}><option>To do</option><option>In progress</option><option>Done</option></select></label>
          </div>
          <div className="form-grid">
            <label className="field-label">Due date <span>*</span><div className="input-icon"><CalendarDays size={15} /><input type="date" min={today} value={values.dueDate} onChange={e => update('dueDate', e.target.value)} /></div>{error('dueDate') && <small className="field-error">{error('dueDate')}</small>}</label>
            <label className="field-label">Assignee email <span>*</span><input type="email" value={values.assignee} onChange={e => update('assignee', e.target.value)} placeholder="name@company.com" />{error('assignee') && <small className="field-error">{error('assignee')}</small>}</label>
          </div>
          {attempted && Object.keys(errors).length > 0 && <div className="validation-note">Please fix the highlighted fields to continue.</div>}
          <div className="modal-actions"><button type="button" className="button-secondary" onClick={onClose}>Cancel</button><button type="submit" className="button-primary"><Plus size={16} /> Create task</button></div>
        </form>
      </section>
    </div>
  )
}
