import { useEffect, useState } from 'react'
import {
  Bell,
  CheckCircle2,
  LayoutList,
  Mail,
  Moon,
  RotateCcw,
  Save,
  Shield,
  Sun,
  User,
} from 'lucide-react'
import { DEFAULT_SETTINGS, settingsSchema } from '../validation/settingsSchema'

export default function SettingsPage({ settings, onSaveSettings }) {
  const [values, setValues] = useState(settings)
  const [errors, setErrors] = useState({})
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    setValues(settings)
  }, [settings])

  const updateField = (key, value) => {
    setValues(current => ({ ...current, [key]: value }))
    if (errors[key]) {
      setErrors(current => ({ ...current, [key]: undefined }))
    }
    if (savedNotice) setSavedNotice(false)
  }

  const handleSubmit = event => {
    event.preventDefault()
    const result = settingsSchema.safeParse(values)
    if (!result.success) {
      setErrors(result.error.flatten().fieldErrors)
      setSavedNotice(false)
      return
    }
    setErrors({})
    onSaveSettings(result.data)
    setSavedNotice(true)
  }

  const handleReset = () => {
    setValues(DEFAULT_SETTINGS)
    setErrors({})
    onSaveSettings(DEFAULT_SETTINGS)
    setSavedNotice(true)
  }

  const fieldError = key => errors[key]?.[0]

  return (
    <>
      <div className="welcome-row">
        <div>
          <div className="page-eyebrow">WORKSPACE PREFERENCES</div>
          <h1>
            Settings <span>✦</span>
          </h1>
          <p>Customize your local profile, task display preferences, and workspace theme.</p>
        </div>
      </div>

      <form className="settings-form" onSubmit={handleSubmit} noValidate>
        <div className="settings-grid">
          <section className="tasks-section settings-card">
            <div className="settings-card-header">
              <span className="stat-icon purple-bg">
                <User size={17} />
              </span>
              <div>
                <h2>Profile Settings</h2>
                <p>Displayed in your workspace header and greeting.</p>
              </div>
            </div>

            <label className="field-label">
              Display Name <span>*</span>
              <input
                type="text"
                value={values.displayName}
                onChange={e => updateField('displayName', e.target.value)}
                placeholder="e.g. Tarunika S"
                maxLength={50}
                aria-invalid={!!fieldError('displayName')}
              />
              {fieldError('displayName') && (
                <small className="field-error">{fieldError('displayName')}</small>
              )}
            </label>

            <label className="field-label">
              Email Address <span>*</span>
              <div className="input-icon">
                <Mail size={15} />
                <input
                  type="email"
                  value={values.email}
                  onChange={e => updateField('email', e.target.value)}
                  placeholder="name@pulseworks.ai"
                  aria-invalid={!!fieldError('email')}
                />
              </div>
              {fieldError('email') && (
                <small className="field-error">{fieldError('email')}</small>
              )}
            </label>

            <div className="local-storage-note">
              <Shield size={14} />
              <span>
                Settings are saved locally in your browser&apos;s localStorage. No server account or authentication is used.
              </span>
            </div>
          </section>

          <section className="tasks-section settings-card">
            <div className="settings-card-header">
              <span className="stat-icon blue-bg">
                <LayoutList size={17} />
              </span>
              <div>
                <h2>Preferences</h2>
                <p>Control workspace notifications and task density.</p>
              </div>
            </div>

            <div className="toggle-list">
              <label className="toggle-row">
                <div className="toggle-copy">
                  <div className="toggle-title">
                    <Bell size={14} />
                    <strong>Email notifications</strong>
                  </div>
                  <p>
                    Preference only — records whether you prefer email updates (this local workspace does not send emails).
                  </p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={values.emailNotifications}
                  onChange={e => updateField('emailNotifications', e.target.checked)}
                />
              </label>

              <label className="toggle-row">
                <div className="toggle-copy">
                  <div className="toggle-title">
                    <LayoutList size={14} />
                    <strong>Compact task view</strong>
                  </div>
                  <p>Use tighter row spacing on the Tasks page to view more items at once.</p>
                </div>
                <input
                  type="checkbox"
                  className="toggle-input"
                  checked={values.compactView}
                  onChange={e => updateField('compactView', e.target.checked)}
                />
              </label>
            </div>
          </section>
        </div>

        <section className="tasks-section settings-card appearance-card">
          <div className="settings-card-header">
            <span className="stat-icon orange-bg">
              {values.theme === 'dark' ? <Moon size={17} /> : <Sun size={17} />}
            </span>
            <div>
              <h2>Appearance</h2>
              <p>Choose a workspace theme compatible with PulseWorks AI.</p>
            </div>
          </div>

          <div className="theme-options" role="radiogroup" aria-label="Workspace theme">
            <button
              type="button"
              role="radio"
              aria-checked={values.theme === 'light'}
              className={`theme-option ${values.theme === 'light' ? 'selected' : ''}`}
              onClick={() => updateField('theme', 'light')}
            >
              <div className="theme-preview theme-preview-light">
                <span className="preview-sidebar" />
                <span className="preview-body">
                  <i />
                  <i />
                </span>
              </div>
              <div className="theme-option-meta">
                <strong>
                  <Sun size={14} /> Light workspace
                </strong>
                <span>Clean daylight canvas with crisp cards</span>
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={values.theme === 'dark'}
              className={`theme-option ${values.theme === 'dark' ? 'selected' : ''}`}
              onClick={() => updateField('theme', 'dark')}
            >
              <div className="theme-preview theme-preview-dark">
                <span className="preview-sidebar" />
                <span className="preview-body">
                  <i />
                  <i />
                </span>
              </div>
              <div className="theme-option-meta">
                <strong>
                  <Moon size={14} /> Slate dark
                </strong>
                <span>Low-glare dark surfaces for focused work</span>
              </div>
            </button>
          </div>
        </section>

        <div className="settings-actions-bar">
          <div className="settings-feedback">
            {savedNotice && (
              <span className="save-success-inline" role="status">
                <CheckCircle2 size={15} /> Settings saved to browser localStorage.
              </span>
            )}
            {Object.keys(errors).length > 0 && (
              <span className="save-error-inline" role="alert">
                Please fix the highlighted fields before saving.
              </span>
            )}
          </div>
          <div className="settings-buttons">
            <button type="button" className="button-secondary" onClick={handleReset}>
              <RotateCcw size={14} /> Reset defaults
            </button>
            <button type="submit" className="button-primary">
              <Save size={15} /> Save settings
            </button>
          </div>
        </div>
      </form>
    </>
  )
}
