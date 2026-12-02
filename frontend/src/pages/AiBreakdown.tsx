import { useState } from 'react'
import { Sparkles, Plus, Save, Copy, Check, Cpu, ListOrdered, HelpCircle, Upload, X, Mic, MicOff } from 'lucide-react'
import type { Task } from '../types'
import { api } from '../lib/api'
import { useVoiceInput } from '../lib/useVoiceInput'

type ClarifyQuestion = { question: string; options: string[] }

type Props = {
  tasks: Task[]
  onSaveAsTask: (title: string, description: string, dueDate: string) => Promise<void>
  onUpdateTask: (task: Task, description: string) => Promise<void>
}

function VoiceBtn({ voice, label }: { voice: ReturnType<typeof useVoiceInput>; label: string }) {
  if (!voice.supported) return null
  return (
    <button
      type="button"
      className={`secondary-btn ai-icon-btn ${voice.listening ? 'listening' : ''}`}
      onClick={voice.toggle}
      title={voice.listening ? 'Stop voice input' : label}
      aria-label={label}
    >
      {voice.listening ? <MicOff size={17} /> : <Mic size={17} />}
    </button>
  )
}

export default function AiBreakdown({ tasks, onSaveAsTask, onUpdateTask }: Props) {
  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [provider, setProvider] = useState<'groq' | 'gemini'>('groq')
  const [numSteps, setNumSteps] = useState<number | null>(null)
  const [questions, setQuestions] = useState<ClarifyQuestion[]>([])
  const [answers, setAnswers] = useState<Record<number, string>>({})
  const [extraNotes, setExtraNotes] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileText, setFileText] = useState('')
  const [uploading, setUploading] = useState(false)
  const [loadingClarify, setLoadingClarify] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [steps, setSteps] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [savedMsg, setSavedMsg] = useState('')

  const appendText = (setter: React.Dispatch<React.SetStateAction<string>>) => (text: string) =>
    setter(prev => (prev.trim() ? `${prev.trim()} ${text}` : text))

  const titleVoice = useVoiceInput(appendText(setTitle))
  const notesVoice = useVoiceInput(appendText(setExtraNotes))

  const pendingTasks = tasks.filter(t => t.status !== 'Completed')
  const selectedTask = tasks.find(t => t.id === selectedTaskId) || null

  async function handleFileUpload(file: File | undefined) {
    if (!file) return
    setUploading(true)
    setError('')
    try {
      const res = await api.extractFileText(file)
      setFileName(res.filename)
      setFileText(res.text)
      if (!title.trim()) setTitle(res.filename.replace(/\.[^/.]+$/, ''))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read uploaded file.')
    } finally {
      setUploading(false)
    }
  }

  async function handleClarify() {
    if (!title.trim() && !fileText.trim()) {
      setError('Please enter a task title or upload a file first.')
      return
    }
    setLoadingClarify(true)
    setError('')
    setQuestions([])
    setAnswers({})
    try {
      const topic = fileText ? `${title.trim() || fileName}\n\nMaterial:\n${fileText.slice(0, 3000)}` : title.trim()
      const result = await api.getClarifyQuestions(topic, provider, dueDate)
      if (!result.length) {
        setError('No clarifying questions returned. Try again.')
      } else {
        setQuestions(result)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch clarifying questions.')
    } finally {
      setLoadingClarify(false)
    }
  }

  async function handleGenerate() {
    if (!title.trim()) return
    setLoading(true)
    setError('')
    setSavedMsg('')
    setCopied(false)
    setSteps('')
    const context = [
      ...questions.map((q, i) => (answers[i] ? `${q.question} -> ${answers[i]}` : '')).filter(Boolean),
      extraNotes.trim() ? `Extra details: ${extraNotes.trim()}` : '',
      fileText.trim() ? `Uploaded material (${fileName}):\n${fileText.trim()}` : '',
    ].filter(Boolean).join('\n\n')

    try {
      const result = await api.getBreakdown(title.trim(), provider, numSteps, context, dueDate)
      if (!result.trim()) {
        setError('AI returned an empty response. Please try again.')
      } else {
        setSteps(result)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not fetch steps.')
    } finally {
      setLoading(false)
    }
  }

  async function saveTask(action: () => Promise<void>, message: string) {
    setSaving(true)
    setError('')
    try {
      await action()
      setSavedMsg(message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task.')
    } finally {
      setSaving(false)
    }
  }

  function handleUpdateExisting() {
    if (!selectedTask || !steps) return
    if (selectedTask.description?.trim() && !window.confirm('Replace existing description on this task?')) return
    saveTask(() => onUpdateTask(selectedTask, steps), 'Updated existing task!')
  }

  const parsedSteps = steps
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .map(line => line.replace(/^\d+[\.\)]\s*/, ''))

  return (
    <div className="page-container">
      <header className="page-header dashboard-header">
        <div>
          <div className="eyebrow">AI ASSISTANT</div>
          <h1>AI Task Breakdown</h1>
          <p>Turn any big task into a clear, step-by-step action plan.</p>
        </div>
      </header>

      <div className="dashboard-grid ai-grid">
        <section className="dashboard-card">
          <div className="section-heading">
            <div>
              <h2>Configure Task</h2>
              <p>Enter a task or pick one from your list.</p>
            </div>
            <div className="progress-trend"><Sparkles size={18} /></div>
          </div>

          {pendingTasks.length > 0 && (
            <div className="form-group">
              <label htmlFor="ai-existing-task">Quick pick from pending tasks</label>
              <select
                id="ai-existing-task"
                value={selectedTaskId ?? ''}
                onChange={(e) => {
                  const id = e.target.value ? Number(e.target.value) : null
                  setSelectedTaskId(id)
                  const found = pendingTasks.find(t => t.id === id)
                  if (found) setTitle(found.title)
                  setDueDate(found?.dueDate || '')
                }}
              >
                <option value="">-- Choose an existing task --</option>
                {pendingTasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
              </select>
            </div>
          )}

          <div className="form-group">
            <label htmlFor="ai-task-title">Task title</label>
            <div className="ai-input-row">
              <input
                id="ai-task-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Prepare physics ray optics notes"
                maxLength={200}
              />
              <VoiceBtn voice={titleVoice} label="Speak task title" />
            </div>
          </div>

          <div className="form-group">
            <label>AI Model</label>
            <div className="ai-pill-group">
              <button type="button" className={`ai-choice-pill ${provider === 'groq' ? 'active' : ''}`} onClick={() => setProvider('groq')}>
                <Cpu size={15} />
                <div><strong>Groq</strong><span>Fast · gpt-oss-20b</span></div>
              </button>
              <button type="button" className={`ai-choice-pill ${provider === 'gemini' ? 'active' : ''}`} onClick={() => setProvider('gemini')}>
                <Sparkles size={15} />
                <div><strong>Gemini</strong><span>Google · 4-hydrogen</span></div>
              </button>
            </div>
          </div>

          <div className="form-group">
            <label>Number of steps</label>
            <div className="ai-step-pills">
              <button type="button" className={`ai-step-pill ${numSteps === null ? 'active' : ''}`} onClick={() => setNumSteps(null)}>
                Auto
              </button>
              {[3, 4, 5, 6, 8].map(n => (
                <button key={n} type="button" className={`ai-step-pill ${numSteps === n ? 'active' : ''}`} onClick={() => setNumSteps(n)}>
                  {n} steps
                </button>
              ))}
            </div>
          </div>

          <div className="form-group">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <label style={{ margin: 0 }}>Clarify for better results (optional)</label>
              <button type="button" className="secondary-btn" style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: 5 }} onClick={handleClarify} disabled={loadingClarify}>
                <HelpCircle size={14} />
                {loadingClarify ? 'Asking...' : 'Ask clarifying questions'}
              </button>
            </div>

            {questions.length > 0 && (
              <div className="ai-box" style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
                {questions.map((q, idx) => (
                  <div key={idx}>
                    <p style={{ margin: '0 0 8px', fontSize: '0.84rem', fontWeight: 700 }}>{q.question}</p>
                    <div className="ai-step-pills">
                      {q.options.map(opt => (
                        <button key={opt} type="button" className={`ai-step-pill ${answers[idx] === opt ? 'active' : ''}`} onClick={() => setAnswers(prev => ({ ...prev, [idx]: prev[idx] === opt ? '' : opt }))}>
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="ai-input-row" style={{ marginTop: 10 }}>
              <input value={extraNotes} onChange={(e) => setExtraNotes(e.target.value)} placeholder="Any extra details? (e.g. deadline, skill level, focus area)" maxLength={300} />
              <button
                type="button"
                className={`secondary-btn ai-icon-btn ${showUpload || fileName ? 'active' : ''}`}
                onClick={() => setShowUpload(prev => !prev)}
                title="Upload material (PDF/TXT)"
                aria-label="Upload material"
              >
                <Plus size={17} />
              </button>
              <VoiceBtn voice={notesVoice} label="Speak extra details" />
            </div>

            {(showUpload || fileName) && (
              <div className="ai-box pop-in" style={{ marginTop: 10 }}>
                <label className="secondary-btn" style={{ padding: '6px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', margin: 0 }}>
                  <Upload size={14} />
                  {uploading ? 'Reading file...' : fileName ? 'Change file' : 'Upload material (PDF/TXT)'}
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.csv,.json"
                    style={{ display: 'none' }}
                    onChange={(e) => { handleFileUpload(e.target.files?.[0]); e.target.value = '' }}
                  />
                </label>
                {fileName && (
                  <div className="ai-file-chip">
                    <span><strong>{fileName}</strong> · {fileText.length.toLocaleString()} chars read</span>
                    <button type="button" onClick={() => { setFileName(''); setFileText('') }} style={{ background: 'none', border: 'none', color: 'var(--muted)', display: 'flex' }} aria-label="Remove file">
                      <X size={15} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <button type="button" className="primary-btn" style={{ width: '100%', marginTop: 6 }} onClick={handleGenerate} disabled={!title.trim() || loading}>
            <Sparkles size={17} className={loading ? 'ai-spin' : undefined} />
            {loading ? 'Generating steps...' : 'Break it down'}
          </button>
          <p style={{ marginTop: 8, marginBottom: 0, textAlign: 'center', fontSize: '0.8rem', color: 'var(--muted)' }}>
            This may take a few seconds.
          </p>

          {error && <p className="form-error" role="alert" style={{ marginTop: 14 }}>{error}</p>}
        </section>

        <section className="dashboard-card">
          <div className="section-heading">
            <div>
              <h2>Action Plan</h2>
              <p>{steps ? `Generated via ${provider === 'groq' ? 'Groq' : 'Gemini'} · ${parsedSteps.length} steps` : 'Your AI-generated steps will appear here.'}</p>
            </div>
            <div className="progress-trend"><ListOrdered size={18} /></div>
          </div>

          {!steps && !loading && (
            <div className="empty-task-state">
              <div className="empty-task-icon"><Sparkles size={22} /></div>
              <h3>Ready when you are</h3>
              <p>Enter a task on the left, pick your model and step count, and click Break it down.</p>
            </div>
          )}

          {loading && (
            <div className="ai-thinking-state">
              <div className="ai-thinking-orb">
                <Sparkles size={24} />
              </div>
              <h3 className="ai-thinking-title">
                Thinking
                <span className="thinking-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
              </h3>
              <p className="ai-thinking-sub">
                {numSteps ? `Breaking "${title}" into ${numSteps} actionable steps.` : `Finding the right steps for "${title}".`}
              </p>
              <div className="ai-skeleton-list" aria-hidden="true">
                {Array.from({ length: Math.min(numSteps ?? 4, 5) }).map((_, i) => (
                  <div
                    key={i}
                    className="ai-skeleton-item"
                    style={{ animationDelay: `${i * 100}ms` }}
                  />
                ))}
              </div>
            </div>
          )}

          {steps && !loading && (
            <div className="pop-in">
              <div className="ai-steps-list">
                {parsedSteps.map((step, i) => (
                  <div key={i} className="ai-step-item" style={{ animationDelay: `${i * 65}ms` }}>
                    <span className="ai-step-num">{i + 1}</span>
                    <span className="ai-step-text">{step}</span>
                  </div>
                ))}
              </div>

              <div className="ai-result-actions">
                {selectedTask && (
                  <button type="button" className="primary-btn" onClick={handleUpdateExisting} disabled={saving}>
                    <Save size={16} />
                    {saving ? 'Saving...' : 'Save to existing task'}
                  </button>
                )}
                <button type="button" className={selectedTask ? 'secondary-btn' : 'primary-btn'} onClick={() => saveTask(() => onSaveAsTask(title.trim(), steps, dueDate), 'Saved as new task!')} disabled={saving}>
                  <Plus size={16} />
                  {saving ? 'Saving...' : 'Save as new task'}
                </button>
                <button type="button" className="secondary-btn" onClick={() => { navigator.clipboard.writeText(steps); setCopied(true); setTimeout(() => setCopied(false), 2000) }}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              {savedMsg && <p style={{ marginTop: 10, color: 'var(--success)', fontSize: '0.85rem', fontWeight: 700 }}>{savedMsg}</p>}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
