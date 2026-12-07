import { useState } from 'react'
import { loginUser, registerUser } from '../services/auth'
import { ShieldCheck, Mail, Lock, User, LoaderCircle, MessageSquare } from 'lucide-react'

export default function AuthPage({ onLogin, onOpenChat }) {
  const [isRegister, setIsRegister] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')

    if (!email.trim() || !password) {
      setError('Email and password are required')
      return
    }

    if (isRegister && !name.trim()) {
      setError('Name is required')
      return
    }

    setLoading(true)

    try {
      if (isRegister) {
        await registerUser({ name, email, password })
        setIsRegister(false)
        setPassword('')
        setError('')
        alert('Registration successful! Please log in.')
      } else {
        const result = await loginUser({ email, password })
        onLogin(result.data)
      }
    } catch (err) {
      setError(err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <ShieldCheck size={30} />
        </div>

        <h1>PulseWorks AI</h1>
        <p className="auth-subtitle">
          {isRegister
            ? 'Create your workspace account'
            : 'Sign in to your workspace'}
        </p>

        <form onSubmit={handleSubmit}>
          {isRegister && (
            <label>
              Full Name
              <div className="auth-input">
                <User size={17} />
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Enter your name"
                  maxLength={50}
                  required
                />
              </div>
            </label>
          )}

          <label>
            Email Address
            <div className="auth-input">
              <Mail size={17} />
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="Enter your email"
                required
              />
            </div>
          </label>

          <label>
            Password
            <div className="auth-input">
              <Lock size={17} />
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter your password"
                minLength={8}
                required
              />
            </div>
          </label>

          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="auth-submit"
            disabled={loading}
          >
            {loading ? (
              <LoaderCircle className="auth-spinner" size={18} />
            ) : (
              isRegister ? 'Create Account' : 'Sign In'
            )}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister
            ? 'Already have an account?'
            : "Don't have an account?"}
          <button
            type="button"
            onClick={() => {
              setIsRegister(!isRegister)
              setError('')
              setPassword('')
            }}
          >
            {isRegister ? 'Sign In' : 'Register'}
          </button>
        </p>

        {onOpenChat && (
          <div className="auth-chat-divider">
            <span>or chat without logging in</span>
            <button
              type="button"
              className="auth-chat-button"
              onClick={onOpenChat}
            >
              <MessageSquare size={17} />
              Open 1-to-1 Live Chat (Auto User ID)
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
