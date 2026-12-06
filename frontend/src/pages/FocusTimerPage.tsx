import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Coffee,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react'
import type { Task } from '../types'
import { api, type FocusMode, type FocusSession, type FocusSummary } from '../lib/api'

type Props = {
  tasks: Task[]
  onNotify: (message: string) => void
}

const MODE_CONFIG: Record<FocusMode, { label: string; seconds: number; subtitle: string }> = {
  focus: {
    label: 'Focus',
    seconds: 25 * 60,
    subtitle: '25-minute deep work session',
  },
  break: {
    label: 'Break',
    seconds: 5 * 60,
    subtitle: '5-minute restorative break',
  },
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

function formatDurationSummary(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  if (safe === 0) return '0m'
  const hours = Math.floor(safe / 3600)
  const mins = Math.floor((safe % 3600) / 60)
  const secs = safe % 60
  if (hours > 0) {
    return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
  }
  if (mins > 0) {
    return secs > 0 && mins < 5 ? `${mins}m ${secs}s` : `${mins}m`
  }
  return `${secs}s`
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function playCompletionChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const notes = [523.25, 659.25, 783.99]
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      const start = ctx.currentTime + idx * 0.14
      gain.gain.setValueAtTime(0.001, start)
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.3)
    })
  } catch {
    // Ignore audio context restrictions.
  }
}

export default function FocusTimerPage({ tasks, onNotify }: Props) {
  const [mode, setMode] = useState<FocusMode>('focus')
  const [secondsLeft, setSecondsLeft] = useState<number>(MODE_CONFIG.focus.seconds)
  const [isRunning, setIsRunning] = useState(false)
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null)
  const [selectedTaskId, setSelectedTaskId] = useState<number | ''>('')
  const [summary, setSummary] = useState<FocusSummary | null>(null)
  const [sessions, setSessions] = useState<FocusSession[]>([])
  const [loadingData, setLoadingData] = useState(true)
  const [syncing, setSyncing] = useState(false)
  const [error, setError] = useState('')

  const endTimeRef = useRef<number | null>(null)
  const completedRef = useRef(false)
  const totalDuration = MODE_CONFIG[mode].seconds
  const elapsedSeconds = Math.max(0, totalDuration - secondsLeft)
  const progressPct = Math.min(100, Math.max(0, Math.round((elapsedSeconds / totalDuration) * 100)))

  const pendingTasks = useMemo(
    () => tasks.filter(task => task.status !== 'Completed'),
    [tasks],
  )

  const loadFocusData = useCallback(async () => {
    try {
      const [summaryRes, sessionsRes] = await Promise.all([
        api.getFocusSummary(),
        api.getFocusSessions(15),
      ])
      setSummary(summaryRes)
      setSessions(sessionsRes)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load focus time summaries.')
    } finally {
      setLoadingData(false)
    }
  }, [])

  useEffect(() => {
    void loadFocusData()
  }, [loadFocusData])

  useEffect(() => {
    if (isRunning) {
      document.title = `${formatClock(secondsLeft)} · ${MODE_CONFIG[mode].label} — Taskly`
    } else {
      document.title = 'Taskly — To-Do App'
    }
    return () => {
      document.title = 'Taskly — To-Do App'
    }
  }, [isRunning, secondsLeft, mode])

  const completeSession = useCallback(async (sessionId: number | null, finishedMode: FocusMode) => {
    const duration = MODE_CONFIG[finishedMode].seconds
    setSyncing(true)
    try {
      if (sessionId !== null) {
        await api.updateFocusSession(sessionId, {
          elapsed_seconds: duration,
          status: 'completed',
        })
      } else {
        await api.createFocusSession({
          mode: finishedMode,
          task_id: finishedMode === 'focus' && selectedTaskId !== '' ? Number(selectedTaskId) : null,
          duration_seconds: duration,
          elapsed_seconds: duration,
          status: 'completed',
        })
      }
      await loadFocusData()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save completed session.')
    } finally {
      setSyncing(false)
    }
  }, [loadFocusData, selectedTaskId])

  useEffect(() => {
    if (!isRunning) return

    endTimeRef.current = Date.now() + secondsLeft * 1000
    completedRef.current = false

    const intervalId = window.setInterval(() => {
      if (endTimeRef.current === null) return
      const remaining = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
      setSecondsLeft(remaining)

      if (remaining <= 0 && !completedRef.current) {
        completedRef.current = true
        window.clearInterval(intervalId)
        endTimeRef.current = null
        setIsRunning(false)

        const finishedSessionId = activeSessionId
        setActiveSessionId(null)
        playCompletionChime()
        onNotify(
          mode === 'focus'
            ? '25-minute focus session complete! Time for a 5-minute break.'
            : '5-minute break complete! Ready to focus again.',
        )
        void completeSession(finishedSessionId, mode)
      }
    }, 250)

    return () => window.clearInterval(intervalId)
  }, [isRunning, mode, activeSessionId, completeSession, onNotify])

  async function handleStart() {
    if (isRunning || syncing) return
    setError('')

    const startingSeconds = secondsLeft <= 0 ? totalDuration : secondsLeft
    if (secondsLeft <= 0) {
      setSecondsLeft(totalDuration)
    }

    setSyncing(true)
    try {
      if (activeSessionId === null) {
        const created = await api.createFocusSession({
          mode,
          task_id: mode === 'focus' && selectedTaskId !== '' ? Number(selectedTaskId) : null,
          duration_seconds: totalDuration,
          elapsed_seconds: totalDuration - startingSeconds,
          status: 'running',
        })
        setActiveSessionId(created.id)
      } else {
        await api.updateFocusSession(activeSessionId, {
          elapsed_seconds: totalDuration - startingSeconds,
          status: 'running',
        })
      }
      setIsRunning(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start focus session.')
    } finally {
      setSyncing(false)
    }
  }

  async function handlePause() {
    if (!isRunning || syncing) return
    const currentRemaining =
      endTimeRef.current !== null
        ? Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
        : secondsLeft

    endTimeRef.current = null
    setIsRunning(false)
    setSecondsLeft(currentRemaining)

    const elapsed = Math.max(0, totalDuration - currentRemaining)
    if (activeSessionId !== null) {
      setSyncing(true)
      try {
        await api.updateFocusSession(activeSessionId, {
          elapsed_seconds: elapsed,
          status: 'paused',
        })
        await loadFocusData()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to pause focus session.')
      } finally {
        setSyncing(false)
      }
    }
  }

  async function handleReset() {
    if (syncing) return
    const currentRemaining =
      isRunning && endTimeRef.current !== null
        ? Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
        : secondsLeft

    endTimeRef.current = null
    setIsRunning(false)
    const elapsed = Math.max(0, totalDuration - currentRemaining)
    const sessionToReset = activeSessionId
    setActiveSessionId(null)
    setSecondsLeft(totalDuration)
    setError('')

    if (sessionToReset !== null) {
      setSyncing(true)
      try {
        await api.updateFocusSession(sessionToReset, {
          elapsed_seconds: elapsed,
          status: 'reset',
        })
        await loadFocusData()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to reset focus session.')
      } finally {
        setSyncing(false)
      }
    }
  }

  async function handleSwitchMode(nextMode: FocusMode) {
    if (nextMode === mode || syncing) return

    if (activeSessionId !== null) {
      const currentRemaining =
        isRunning && endTimeRef.current !== null
          ? Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
          : secondsLeft
      const elapsed = Math.max(0, totalDuration - currentRemaining)
      const sessionToClose = activeSessionId

      endTimeRef.current = null
      setIsRunning(false)
      setActiveSessionId(null)
      setSyncing(true)
      try {
        await api.updateFocusSession(sessionToClose, {
          elapsed_seconds: elapsed,
          status: elapsed > 0 ? 'paused' : 'reset',
        })
        await loadFocusData()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to save previous session.')
      } finally {
        setSyncing(false)
      }
    } else {
      endTimeRef.current = null
      setIsRunning(false)
    }

    setMode(nextMode)
    setSecondsLeft(MODE_CONFIG[nextMode].seconds)
    setError('')
  }

  async function handleDeleteSession(sessionId: number) {
    setError('')
    try {
      await api.deleteFocusSession(sessionId)
      await loadFocusData()
      onNotify('Focus session removed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete focus session.')
    }
  }

  const maxTaskFocus = summary?.by_task.length ? summary.by_task[0].focus_seconds : 1
  const statusLabel = isRunning
    ? mode === 'focus'
      ? 'Focusing'
      : 'On Break'
    : activeSessionId !== null
      ? 'Paused'
      : secondsLeft === 0
        ? 'Completed'
        : 'Ready'

  return (
    <div className="page-container">
      <header className="page-header dashboard-header">
        <div>
          <div className="eyebrow">POMODORO WORKSPACE</div>
          <h1>Focus Timer</h1>
          <p>Stay locked in with 25-minute focus sprints and 5-minute breaks.</p>
        </div>
      </header>

      {error && (
        <p className="app-error" role="alert">
          {error}
        </p>
      )}

      {/* TIME SUMMARIES */}
      <div className="stats-grid">
        <div className="stat-card stat-card-purple">
          <div className="stat-icon">
            <Flame size={19} />
          </div>
          <div className="stat-label">Today&apos;s Focus</div>
          <div className="stat-value">
            {loadingData ? '—' : formatDurationSummary(summary?.today_focus_seconds ?? 0)}
          </div>
          <div className="stat-description">
            {summary?.today_sessions_count ?? 0} session{summary?.today_sessions_count === 1 ? '' : 's'} today
          </div>
        </div>

        <div className="stat-card stat-card-peach">
          <div className="stat-icon">
            <Clock size={19} />
          </div>
          <div className="stat-label">This Week</div>
          <div className="stat-value">
            {loadingData ? '—' : formatDurationSummary(summary?.week_focus_seconds ?? 0)}
          </div>
          <div className="stat-description">
            {summary?.week_sessions_count ?? 0} session{summary?.week_sessions_count === 1 ? '' : 's'} this week
          </div>
        </div>

        <div className="stat-card stat-card-green">
          <div className="stat-icon">
            <CheckCircle2 size={19} />
          </div>
          <div className="stat-label">Completed Cycles</div>
          <div className="stat-value">
            {loadingData ? '—' : summary?.completed_focus_sessions ?? 0}
          </div>
          <div className="stat-description">
            {summary?.completed_break_sessions ?? 0} break{summary?.completed_break_sessions === 1 ? '' : 's'} finished
          </div>
        </div>

        <div className="stat-card stat-card-red">
          <div className="stat-icon">
            <Coffee size={19} />
          </div>
          <div className="stat-label">Total Time Tracked</div>
          <div className="stat-value">
            {loadingData
              ? '—'
              : formatDurationSummary((summary?.total_focus_seconds ?? 0) + (summary?.total_break_seconds ?? 0))}
          </div>
          <div className="stat-description">
            Focus {formatDurationSummary(summary?.total_focus_seconds ?? 0)} · Break{' '}
            {formatDurationSummary(summary?.total_break_seconds ?? 0)}
          </div>
        </div>
      </div>

      {/* MAIN TIMER + SUMMARIES */}
      <div className="focus-layout">
        <section className="dashboard-card focus-timer-card">
          <div className="focus-mode-tabs" role="tablist" aria-label="Timer mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'focus'}
              className={`focus-mode-btn ${mode === 'focus' ? 'active' : ''}`}
              onClick={() => void handleSwitchMode('focus')}
              disabled={syncing}
            >
              <Timer size={16} />
              Focus (25:00)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'break'}
              className={`focus-mode-btn ${mode === 'break' ? 'active' : ''}`}
              onClick={() => void handleSwitchMode('break')}
              disabled={syncing}
            >
              <Coffee size={16} />
              Break (05:00)
            </button>
          </div>

          <div className="focus-ring-wrap">
            <div
              className={`focus-ring ${mode === 'break' ? 'break-mode' : ''}`}
              style={{
                background: `
                  radial-gradient(circle at center, var(--surface) 60%, transparent 61%),
                  conic-gradient(${mode === 'focus' ? 'var(--primary)' : 'var(--success)'} ${progressPct}%, var(--rose) 0)
                `,
              }}
            >
              <div className="focus-ring-inner">
                <span className={`focus-status-pill ${isRunning ? 'running' : ''}`}>
                  {statusLabel}
                </span>
                <strong className="focus-clock" aria-live="off">
                  {formatClock(secondsLeft)}
                </strong>
                <span className="focus-clock-sub">{MODE_CONFIG[mode].subtitle}</span>
              </div>
            </div>
          </div>

          {mode === 'focus' && (
            <div className="focus-task-picker">
              <label htmlFor="focus-task-select">Link to a task (optional)</label>
              <select
                id="focus-task-select"
                value={selectedTaskId}
                onChange={event =>
                  setSelectedTaskId(event.target.value ? Number(event.target.value) : '')
                }
                disabled={isRunning || activeSessionId !== null}
              >
                <option value="">General focus session</option>
                {pendingTasks.map(task => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="focus-controls">
            {!isRunning ? (
              <button
                type="button"
                className="primary-btn focus-control-main"
                onClick={() => void handleStart()}
                disabled={syncing}
              >
                <Play size={18} />
                {activeSessionId !== null ? 'Resume' : 'Start'}
              </button>
            ) : (
              <button
                type="button"
                className="primary-btn focus-control-main"
                onClick={() => void handlePause()}
                disabled={syncing}
              >
                <Pause size={18} />
                Pause
              </button>
            )}

            <button
              type="button"
              className="secondary-btn focus-control-reset"
              onClick={() => void handleReset()}
              disabled={syncing || (secondsLeft === totalDuration && activeSessionId === null)}
            >
              <RotateCcw size={17} />
              Reset
            </button>
          </div>
        </section>

        <div className="focus-side-column">
          {/* TIME BY TASK */}
          <section className="dashboard-card">
            <div className="section-heading">
              <div>
                <h2>Focus Time by Task</h2>
                <p>See where your deep-work minutes are going.</p>
              </div>
            </div>

            {!summary || summary.by_task.length === 0 ? (
              <div className="admin-empty-state">
                Link a task when starting a 25-minute sprint to track time per task.
              </div>
            ) : (
              <div className="focus-task-summary-list">
                {summary.by_task.map(item => {
                  const pct = Math.max(6, Math.round((item.focus_seconds / maxTaskFocus) * 100))
                  return (
                    <div className="focus-task-summary-item" key={item.task_id}>
                      <div className="focus-task-summary-head">
                        <span className="focus-task-summary-title" title={item.task_title}>
                          {item.task_title}
                        </span>
                        <strong>{formatDurationSummary(item.focus_seconds)}</strong>
                      </div>
                      <div className="report-bar-track">
                        <span className="report-bar-fill" style={{ width: `${pct}%`, background: 'var(--primary)' }} />
                      </div>
                      <small className="focus-task-summary-meta">
                        {item.sessions_count} session{item.sessions_count === 1 ? '' : 's'}
                      </small>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

          {/* RECENT SESSIONS */}
          <section className="dashboard-card">
            <div className="section-heading">
              <div>
                <h2>Recent Sessions</h2>
                <p>History synced with the Taskly backend.</p>
              </div>
            </div>

            {loadingData ? (
              <div className="admin-empty-state">Loading sessions...</div>
            ) : sessions.length === 0 ? (
              <div className="admin-empty-state">
                No focus sessions logged yet. Press Start to begin!
              </div>
            ) : (
              <div className="focus-history-list">
                {sessions.map(item => (
                  <div className="focus-history-row" key={item.id}>
                    <div className="focus-history-info">
                      <div className="focus-history-top">
                        <span className={`focus-mode-pill ${item.mode}`}>
                          {item.mode === 'focus' ? 'Focus' : 'Break'}
                        </span>
                        <span className="focus-history-title">
                          {item.task_title || (item.mode === 'focus' ? 'General focus' : 'Short break')}
                        </span>
                      </div>
                      <div className="focus-history-meta">
                        <span>
                          {formatDurationSummary(item.elapsed_seconds)} / {formatDurationSummary(item.duration_seconds)}
                        </span>
                        <span>·</span>
                        <span>{formatTimestamp(item.created_at)}</span>
                      </div>
                    </div>

                    <div className="focus-history-right">
                      <span className={`focus-state-badge ${item.status}`}>{item.status}</span>
                      <button
                        type="button"
                        className="milestone-del-btn"
                        onClick={() => void handleDeleteSession(item.id)}
                        title="Delete session"
                        aria-label="Delete session"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
