import { useState, type FormEvent, type MouseEvent } from 'react'
import { ArrowRight, Check, X } from 'lucide-react'
import monkeyImage from '../assets/monkey-login-original.png'
import { api } from '../lib/api'

type Props = {
  onLogin: (token: string, role: 'user' | 'admin', remember: boolean) => void
  authError?: string
}

type AuthMode = 'login' | 'register'

export default function AuthPage({ onLogin, authError }: Props) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [isOpen, setIsOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  function openAuth(selectedMode: AuthMode) {
    setMode(selectedMode)
    setError('')
    setIsOpen(true)
  }

  function closeAuth() {
    if (submitting) return
    setIsOpen(false)
    setError('')
  }

  function stopOverlayClose(event: MouseEvent<HTMLElement>) {
    event.stopPropagation()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    if (mode === 'register' && !name.trim()) {
      setError('Please enter your name.')
      return
    }

    if (!email.trim() || !password.trim()) {
      setError('Please enter your email and password.')
      return
    }

    try {
      setSubmitting(true)

      if (mode === 'register') {
        await api.register(name.trim(), email.trim(), password)
      }

      const result = await api.login(email.trim(), password)
      onLogin(result.access_token, result.role, remember)
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Unable to sign in. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="taskly-welcome">
      <div className="taskly-welcome-image">
        <img src={monkeyImage} alt="Taskly monkey illustration" />
      </div>

      <div className="taskly-welcome-overlay" aria-hidden="true" />

      <div className="taskly-welcome-brand">
        <span className="taskly-welcome-brand-icon">
          <Check size={20} strokeWidth={3} />
        </span>
        <span className="taskly-welcome-brand-copy">
          <strong>
            Taskly<span className="taskly-brand-dot">.</span>
          </strong>
          <small>Make every day count</small>
        </span>
      </div>

      <div className="taskly-welcome-actions">
        <button
          type="button"
          className="taskly-welcome-signin"
          onClick={() => openAuth('login')}
        >
          Sign In
        </button>

        <button
          type="button"
          className="taskly-welcome-signup"
          onClick={() => openAuth('register')}
        >
          Sign Up <ArrowRight size={16} />
        </button>
      </div>

      <section className="taskly-welcome-card">
        <span className="taskly-welcome-eyebrow">A LITTLE MORE ORGANIZED</span>

        <h1>
          Small steps.
          <br />
          Big achievements.
        </h1>

        <p>
          Bring your daily tasks together and make progress one day at a time.
        </p>

        <button
          type="button"
          className="taskly-welcome-cta"
          onClick={() => openAuth('login')}
        >
          Get Started <ArrowRight size={17} />
        </button>
      </section>

      {isOpen && (
        <div
          className="taskly-auth-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeAuth()
          }}
        >
          <section
            className="taskly-auth-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="taskly-auth-heading"
            onMouseDown={stopOverlayClose}
          >
            <button
              type="button"
              className="taskly-auth-close"
              onClick={closeAuth}
              aria-label="Close authentication form"
              disabled={submitting}
            >
              <X size={19} />
            </button>

            <div className="taskly-auth-logo">
              <span className="taskly-auth-logo-icon">
                <Check size={18} strokeWidth={3} />
              </span>
              <span>
                Taskly<span className="taskly-brand-dot">.</span>
              </span>
            </div>

            <h2 id="taskly-auth-heading">
              {mode === 'login' ? 'Welcome back!' : 'Create your account'}
            </h2>

            <p className="taskly-auth-subtitle">
              {mode === 'login'
                ? 'Sign in to keep your day moving.'
                : 'Join Taskly and start organizing your day.'}
            </p>

            {(error || authError) && (
              <div className="taskly-auth-error" role="alert">
                {error || authError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              {mode === 'register' && (
                <div className="taskly-auth-field">
                  <label htmlFor="taskly-name">Full name</label>
                  <input
                    id="taskly-name"
                    type="text"
                    placeholder="Enter your name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    minLength={1}
                    maxLength={100}
                    required
                  />
                </div>
              )}

              <div className="taskly-auth-field">
                <label htmlFor="taskly-email">Email address</label>
                <input
                  id="taskly-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </div>

              <div className="taskly-auth-field">
                <label htmlFor="taskly-password">Password</label>
                <input
                  id="taskly-password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={6}
                  maxLength={72}
                  required
                />
              </div>

              {mode === 'login' && (
                <label className="taskly-auth-remember">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                  <span className="taskly-auth-check">
                    {remember && <Check size={13} strokeWidth={3} />}
                  </span>
                  Remember me
                </label>
              )}

              <button
                type="submit"
                className="taskly-auth-submit"
                disabled={submitting}
              >
                {submitting
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In'
                    : 'Create Account'}
                {!submitting && <ArrowRight size={17} />}
              </button>
            </form>

            <div className="taskly-auth-switch">
              {mode === 'login'
                ? 'New to Taskly?'
                : 'Already have an account?'}

              <button
                type="button"
                onClick={() => {
                  setMode(mode === 'login' ? 'register' : 'login')
                  setError('')
                }}
              >
                {mode === 'login' ? 'Create an account' : 'Sign in'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
