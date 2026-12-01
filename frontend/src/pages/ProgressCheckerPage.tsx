import { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Flag,
  History,
  Lightbulb,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { api } from '../lib/api'
import type {
  ProgressCheckResponse,
  ProgressHistoryItem,
  StructuredProgressReport,
  TaskProgressDetails,
} from '../lib/api'
import type { Task } from '../types'

type Provider = 'gemini' | 'grok'

type Props = {
  tasks: Task[]
  onNotify: (message: string) => void
}

function evalBadgeClass(status: StructuredProgressReport['progress_evaluation']) {
  if (status === 'On Track') return 'eval-badge on-track'
  if (status === 'Needs Improvement') return 'eval-badge needs-improvement'
  return 'eval-badge falling-behind'
}

export default function ProgressCheckerPage({ tasks, onNotify }: Props) {
  // Existing form state (preserved)
  const [taskId, setTaskId] = useState('')
  const [progressUpdate, setProgressUpdate] = useState('')
  const [provider, setProvider] = useState<Provider>('gemini')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ProgressCheckResponse | null>(null)

  // New enhancement state
  const [challenges, setChallenges] = useState('')
  const [percentage, setPercentage] = useState(0)

  const [details, setDetails] = useState<TaskProgressDetails | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [detailsError, setDetailsError] = useState('')

  const [selectedHistory, setSelectedHistory] = useState<ProgressHistoryItem | null>(null)

  async function loadTaskDetails(id: number) {
    setDetailsLoading(true)
    setDetailsError('')
    try {
      const data = await api.getTaskProgressDetails(id)
      setDetails(data)
      setPercentage(data.latest_percentage)
      setSelectedHistory(null)
    } catch (err) {
      setDetailsError(err instanceof Error ? err.message : 'Failed to load task progress details.')
    } finally {
      setDetailsLoading(false)
    }
  }

  useEffect(() => {
    if (!taskId) {
      setDetails(null)
      setPercentage(0)
      setSelectedHistory(null)
      return
    }
    void loadTaskDetails(Number(taskId))
  }, [taskId])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!taskId) {
      setError('Please select a task.')
      return
    }
    const trimmed = progressUpdate.trim()
    if (trimmed.length < 10) {
      setError('Please enter at least 10 characters describing your progress.')
      return
    }

    setLoading(true)
    setError('')
    try {
      const data = await api.checkProgress({
        task_id: Number(taskId),
        progress_update: trimmed,
        provider,
        progress_percentage: percentage,
        challenges: challenges.trim() || undefined,
      })
      setResult(data)
      onNotify('Progress report generated and saved!')
      await loadTaskDetails(Number(taskId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to check progress.')
    } finally {
      setLoading(false)
    }
  }

  const activeStructured: StructuredProgressReport | null =
    result?.structured_report ?? details?.history.find(h => h.structured_report)?.structured_report ?? null

  return (
    <div className="page-shell">
      <div className="page-header">
        <p className="eyebrow">AI FEATURE</p>
        <h1 className="page-title">AI Progress Tracker</h1>
        <p className="page-subtitle">
          Select a task, describe what you have done, and get an AI-generated progress report.
        </p>
      </div>

      {/* Existing Check Progress Form (preserved) */}
      <form className="dashboard-card progress-checker-input" onSubmit={handleSubmit}>
        <div className="card-head">
          <div>
            <h2>Check your progress</h2>
            <p className="card-sub">
              Your task details and progress update are sent to the selected AI.
            </p>
          </div>
          <Activity size={20} />
        </div>

        <label className="assistant-field">
          <span>Select a task</span>
          <select value={taskId} onChange={e => setTaskId(e.target.value)} disabled={loading}>
            <option value="">— choose a task —</option>
            {tasks.map(t => (
              <option key={t.id} value={t.id}>
                {t.title} ({t.status})
              </option>
            ))}
          </select>
        </label>

        <label className="assistant-field">
          <span>Progress update</span>
          <textarea
            rows={4}
            maxLength={2000}
            placeholder="Describe what you have completed and what is still pending. The AI will only use what you write here."
            value={progressUpdate}
            onChange={e => setProgressUpdate(e.target.value)}
            disabled={loading}
          />
          <span className="char-count">{progressUpdate.length} / 2000</span>
        </label>

        <label className="assistant-field">
          <span>Challenges &amp; blockers (optional)</span>
          <textarea
            rows={2}
            maxLength={1000}
            placeholder="Describe any difficulties or blockers you faced so AI can suggest practical ways to solve them."
            value={challenges}
            onChange={e => setChallenges(e.target.value)}
            disabled={loading}
          />
        </label>


        <fieldset className="provider-fieldset">
          <legend>AI provider</legend>
          <div className="provider-options">
            {([
              { id: 'gemini', label: 'Gemini' },
              { id: 'grok', label: 'Groq' },
            ] as const).map(opt => (
              <label
                key={opt.id}
                className={`provider-option ${provider === opt.id ? 'selected' : ''}`}
              >
                <input
                  type="radio"
                  name="provider"
                  value={opt.id}
                  checked={provider === opt.id}
                  onChange={() => setProvider(opt.id)}
                  disabled={loading}
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        {error && (
          <p className="app-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="assistant-submit" disabled={loading}>
          <CheckCircle2 size={17} />
          {loading ? 'Checking progress...' : 'Check Progress'}
        </button>

        {loading && (
          <p className="progress-loading-note">
            Contacting {provider === 'grok' ? 'Groq' : 'Gemini'} AI...
          </p>
        )}
      </form>

      {/* =====================================================================
          NEW SECTIONS BELOW EXISTING INTERFACE
         ===================================================================== */}

      {!taskId ? (
        <div className="dashboard-card tracker-empty-state">
          <TrendingUp size={22} />
          <p>
            Select a task above to view its <strong>Progress Percentage</strong>,{' '}
            <strong>AI Insights</strong>, and <strong>Progress History</strong>.
          </p>
        </div>
      ) : detailsLoading && !details ? (
        <div className="dashboard-card tracker-empty-state">
          <p>Loading task progress details...</p>
        </div>
      ) : (
        <>
          {detailsError && (
            <p className="app-error" role="alert">
              {detailsError}
            </p>
          )}

          {/* 1. Progress Percentage Tracker */}
          <div className="dashboard-card tracker-section-card">
            <div className="card-head">
              <div>
                <h2>1. Progress Percentage Tracker</h2>
                <p className="card-sub">Completion progress for this task.</p>
              </div>
              <div className="pct-badges">
                {details?.previous_percentage !== null &&
                  details?.previous_percentage !== undefined && (
                    <span className="pct-badge prev">
                      Previous: {details.previous_percentage}%
                    </span>
                  )}
                <span className="pct-badge current">Current: {percentage}%</span>
              </div>
            </div>

            <div className="pct-bar-track" aria-label="Task progress bar">
              <div className="pct-bar-fill" style={{ width: `${percentage}%` }} />
            </div>
          </div>

          {/* 2 & 3 & 5. Structured AI Progress Report, AI Suggestions & Progress Comparison */}
          {activeStructured && (
            <div className="tracker-structured-stack">
              <div className="dashboard-card tracker-section-card">
                <div className="card-head">
                  <div>
                    <h2>2. Structured AI Progress Report</h2>
                    <p className="card-sub">
                      Estimated completion: {activeStructured.estimated_completion_time}
                    </p>
                  </div>
                  <span className={evalBadgeClass(activeStructured.progress_evaluation)}>
                    {activeStructured.progress_evaluation}
                  </span>
                </div>

                <p className="structured-summary">{activeStructured.progress_summary}</p>

                <div className="structured-grid">
                  <div className="structured-box">
                    <h3>
                      <CheckCircle2 size={16} /> Strengths
                    </h3>
                    <ul>
                      {activeStructured.strengths.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="structured-box">
                    <h3>
                      <AlertTriangle size={16} /> Areas for Improvement
                    </h3>
                    <ul>
                      {activeStructured.areas_for_improvement.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="structured-box">
                    <h3>
                      <Sparkles size={16} /> Recommended Next Steps
                    </h3>
                    <ul>
                      {activeStructured.recommended_next_steps.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  {activeStructured.challenge_solutions.length > 0 && (
                    <div className="structured-box challenge-box">
                      <h3>
                        <Flag size={16} /> Overcoming Challenges
                      </h3>
                      <ul>
                        {activeStructured.challenge_solutions.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Dedicated AI Suggestions */}
              <div className="dashboard-card tracker-section-card">
                <div className="card-head">
                  <div>
                    <h2>3. Personalized AI Suggestions</h2>
                    <p className="card-sub">
                      Tailored recommendations based on your task and latest update.
                    </p>
                  </div>
                  <Lightbulb size={20} />
                </div>
                <div className="suggestions-grid">
                  {activeStructured.personalized_suggestions.map((sug, i) => (
                    <div key={i} className="suggestion-chip-card">
                      <span className="suggestion-num">{i + 1}</span>
                      <p>{sug}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5. Progress Comparison */}
              {activeStructured.comparison && (
                <div className="dashboard-card tracker-section-card">
                  <div className="card-head">
                    <div>
                      <h2>4. Progress Comparison (vs. Previous Update)</h2>
                      <p className="card-sub">
                        Comparing {activeStructured.comparison.previous_percentage ?? 0}% →{' '}
                        {activeStructured.comparison.current_percentage}%
                      </p>
                    </div>
                    {activeStructured.comparison.percentage_delta !== null && (
                      <span
                        className={`delta-badge ${
                          activeStructured.comparison.percentage_delta >= 0 ? 'up' : 'down'
                        }`}
                      >
                        {activeStructured.comparison.percentage_delta >= 0 ? (
                          <ArrowUpRight size={15} />
                        ) : (
                          <ArrowDownRight size={15} />
                        )}
                        {activeStructured.comparison.percentage_delta >= 0 ? '+' : ''}
                        {activeStructured.comparison.percentage_delta}%
                      </span>
                    )}
                  </div>

                  <div className="structured-grid">
                    <div className="structured-box">
                      <h3>Work Completed Since Last Check</h3>
                      <p>{activeStructured.comparison.work_completed_since_previous}</p>
                    </div>
                    <div className="structured-box">
                      <h3>Improvements Noticed</h3>
                      <p>{activeStructured.comparison.improvements_noticed}</p>
                    </div>
                    <div className="structured-box">
                      <h3>Remaining Work</h3>
                      <p>{activeStructured.comparison.remaining_work}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. Progress History */}
          <div className="dashboard-card tracker-section-card">
            <div className="card-head">
              <div>
                <h2>Progress History</h2>
                <p className="card-sub">
                  Saved updates and AI reports for this task ({details?.history.length ?? 0})
                </p>
              </div>
              <History size={20} />
            </div>

            {details && details.history.length > 0 ? (
              <div className="history-list">
                {details.history.map(item => {
                  const isOpen = selectedHistory?.id === item.id
                  return (
                    <div key={item.id} className="history-item">
                      <div className="history-item-head">
                        <div className="history-meta">
                          <span className="pct-badge current">{item.progress_percentage}%</span>
                          <span className="history-provider">{item.provider}</span>
                          <span className="history-date">
                            {new Date(item.created_at).toLocaleString()}
                          </span>
                        </div>
                        {(item.gemini_report || item.grok_report) && (
                          <button
                            type="button"
                            className="history-toggle-btn"
                            onClick={() => setSelectedHistory(isOpen ? null : item)}
                          >
                            {isOpen ? 'Hide AI Report' : 'View AI Report'}
                          </button>
                        )}
                      </div>
                      <p className="history-update-text">{item.progress_update}</p>
                      {item.challenges && (
                        <p className="history-challenges">
                          <strong>Challenges:</strong> {item.challenges}
                        </p>
                      )}
                      {isOpen && (
                        <div className="history-reports">
                          {item.gemini_report && (
                            <pre className="progress-report-text">
                              <strong>Gemini ({item.gemini_time_seconds ?? '-'}s):</strong>
                              {'\n'}
                              {item.gemini_report}
                            </pre>
                          )}
                          {item.grok_report && (
                            <pre className="progress-report-text">
                              <strong>Grok ({item.grok_time_seconds ?? '-'}s):</strong>
                              {'\n'}
                              {item.grok_report}
                            </pre>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <p className="tracker-muted-note">
                No saved progress history yet. Submit a Check Progress update above to start
                tracking!
              </p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
