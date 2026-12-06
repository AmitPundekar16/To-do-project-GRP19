import { useEffect, useState } from 'react'
import {
  CalendarClock,
  Clock3,
  Send,
  Sparkles,
  Plus,
  Trash2,
  Save,
  Pencil,
} from 'lucide-react'
import type { Task } from '../types'
import './DailyPlannerPage.css'

const API = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

type ScheduleItem = {
  task_id: number | null
  title: string
  start_time: string
  end_time: string
  description?: string
  type: 'task' | 'break'
}

type PlanResponse = {
  start_time: string
  end_time: string
  schedule: ScheduleItem[]
  message?: string
}

type Props = {
  tasks: Task[]
  onNotify: (message: string) => void
}

function getToken() {
  return localStorage.getItem('token') || sessionStorage.getItem('token')
}

async function callApi<T>(
  path: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${API}/daily-plan${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(getToken()
        ? { Authorization: `Bearer ${getToken()}` }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })

  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new Error(data.detail || 'Unable to complete your request.')
  }

  return response.json() as Promise<T>
}

export default function DailyPlannerPage({ tasks, onNotify }: Props) {
  const [startTime, setStartTime] = useState('09:00 AM')
  const [endTime, setEndTime] = useState('11:00 PM')
  const [schedule, setSchedule] = useState<ScheduleItem[]>([])
  const [message, setMessage] = useState('')
  const [chatInput, setChatInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [chatLoading, setChatLoading] = useState(false)
  const [editingIndex, setEditingIndex] = useState<number | null>(null)

  useEffect(() => {
    callApi<PlanResponse | null>('')
      .then(plan => {
        if (plan) {
          setStartTime(plan.start_time)
          setEndTime(plan.end_time)
          setSchedule(plan.schedule)
        }
      })
      .catch(() => {
        // No saved plan yet. The empty planner will be displayed.
      })
  }, [])

  async function generatePlan() {
    setLoading(true)
    setMessage('')

    try {
      const plan = await callApi<PlanResponse>(
        '/generate',
        'POST',
        {
          start_time: startTime,
          end_time: endTime,
        },
      )

      setSchedule(plan.schedule)
      onNotify('Your daily plan has been generated.')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to generate your plan.',
      )
    } finally {
      setLoading(false)
    }
  }

  async function modifySchedule() {
    if (!chatInput.trim()) return

    setChatLoading(true)
    setMessage('')

    try {
      const result = await callApi<PlanResponse>(
        '/chat',
        'POST',
        { message: chatInput.trim() },
      )

      setSchedule(result.schedule)
      setMessage(result.message || 'Your schedule has been updated.')
      setChatInput('')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to update your schedule.',
      )
    } finally {
      setChatLoading(false)
    }
  }

  async function saveSchedule() {
    try {
      await callApi<PlanResponse>(
        '',
        'PUT',
        {
          start_time: startTime,
          end_time: endTime,
          schedule,
        },
      )

      onNotify('Your schedule changes have been saved.')
      setMessage('Your changes have been saved.')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to save your schedule.',
      )
    }
  }

  function updateItem(index: number, changes: Partial<ScheduleItem>) {
    setSchedule(current =>
      current.map((item, i) =>
        i === index ? { ...item, ...changes } : item,
      ),
    )
  }

  function addItem() {
    setSchedule(current => [
      ...current,
      {
        task_id: null,
        title: 'New schedule item',
        start_time: '12:00 PM',
        end_time: '01:00 PM',
        description: '',
        type: 'task',
      },
    ])

    setEditingIndex(schedule.length)
  }

  function deleteItem(index: number) {
    setSchedule(current =>
      current.filter((_, i) => i !== index),
    )
    setEditingIndex(null)
  }

  const pendingCount = tasks.filter(
    task => task.status === 'Pending',
  ).length

  return (
    <div className="daily-planner-page">
      <div className="daily-planner-heading">
        <div className="daily-planner-heading-icon">
          <Sparkles size={21} />
        </div>

        <div>
          <h1>AI Daily Planner</h1>
          <p>Plan your day and make every hour count.</p>
        </div>
      </div>

      <div className="daily-planner-grid">
        {/* LEFT COLUMN */}
        <section className="daily-planner-left">
          <div className="planner-card planner-controls">
            <div className="planner-section-title">
              <CalendarClock size={19} />
              <h2>Plan my day</h2>
            </div>

            <p className="planner-muted">
              Organize your actual pending tasks into a practical daily plan.
            </p>

            <div className="planner-hours">
              <label>
                Start time
                <input
                  type="text"
                  value={startTime}
                  onChange={e => setStartTime(e.target.value)}
                  placeholder="09:00 AM"
                />
              </label>

              <label>
                End time
                <input
                  type="text"
                  value={endTime}
                  onChange={e => setEndTime(e.target.value)}
                  placeholder="11:00 PM"
                />
              </label>
            </div>

            <p className="planner-task-count">
              {pendingCount} pending task{pendingCount === 1 ? '' : 's'} available
            </p>

            <button
              className="planner-primary-btn"
              onClick={generatePlan}
              disabled={loading}
            >
              <Sparkles size={17} />
              {loading ? 'Generating your plan...' : 'Generate daily plan'}
            </button>

            <p className="planner-privacy">
              Your task details are sent to Gemini through your backend.
            </p>
          </div>

          {/* GEMINI CHAT */}
          <div className="planner-card planner-chat-card">
            <div className="planner-section-title">
              <Sparkles size={19} />
              <h2>Modify your schedule</h2>
            </div>

            <p className="planner-muted">
              Chat with Gemini to change your schedule.
            </p>

            <div className="planner-suggestions">
              <button
                onClick={() =>
                  setChatInput('Move my study session to 5 PM.')
                }
              >
                Move my study session to 5 PM
              </button>

              <button
                onClick={() =>
                  setChatInput('Give my highest priority task more time.')
                }
              >
                Give my highest priority task more time
              </button>
            </div>

            <div className="planner-chat-input">
              <input
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    void modifySchedule()
                  }
                }}
                placeholder="Tell Gemini how to change your schedule..."
                disabled={!schedule.length || chatLoading}
              />

              <button
                onClick={modifySchedule}
                disabled={
                  !schedule.length ||
                  !chatInput.trim() ||
                  chatLoading
                }
                aria-label="Send schedule instruction"
              >
                <Send size={17} />
              </button>
            </div>

            {!schedule.length && (
              <p className="planner-chat-hint">
                Generate your daily plan first to modify it.
              </p>
            )}
          </div>
        </section>

        {/* RIGHT COLUMN */}
        <section className="planner-card planner-result-card">
          <div className="planner-result-header">
            <div>
              <span className="planner-eyebrow">YOUR PLAN</span>
              <h2>Your daily plan</h2>
              <p className="planner-muted">
                Your personalized schedule
              </p>
            </div>

            <Sparkles
              size={20}
              className="planner-result-sparkle"
            />
          </div>

          {message && (
            <div className="planner-feedback">
              {message}
            </div>
          )}

          {!schedule.length ? (
            <div className="planner-empty">
              <div className="planner-empty-icon">
                <CalendarClock size={27} />
              </div>

              <p>
                Set your working hours and generate your daily plan to begin.
              </p>
            </div>
          ) : (
            <>
              <div className="planner-timeline">
                {schedule.map((item, index) => (
                  <div
                    className="planner-timeline-item"
                    key={`${item.task_id ?? 'custom'}-${index}`}
                  >
                    <div className="planner-timeline-marker">
                      <span />
                    </div>

                    <div className="planner-timeline-content">
                      {editingIndex === index ? (
                        <div className="planner-edit-fields">
                          <input
                            value={item.title}
                            onChange={e =>
                              updateItem(index, {
                                title: e.target.value,
                              })
                            }
                            placeholder="Task title"
                          />

                          <div className="planner-edit-times">
                            <input
                              value={item.start_time}
                              onChange={e =>
                                updateItem(index, {
                                  start_time: e.target.value,
                                })
                              }
                              placeholder="Start time"
                            />

                            <input
                              value={item.end_time}
                              onChange={e =>
                                updateItem(index, {
                                  end_time: e.target.value,
                                })
                              }
                              placeholder="End time"
                            />
                          </div>

                          <input
                            value={item.description || ''}
                            onChange={e =>
                              updateItem(index, {
                                description: e.target.value,
                              })
                            }
                            placeholder="Description"
                          />

                          <div className="planner-edit-actions">
                            <button
                              onClick={() => setEditingIndex(null)}
                            >
                              <Save size={15} />
                              Done
                            </button>

                            <button
                              onClick={() => deleteItem(index)}
                            >
                              <Trash2 size={15} />
                              Delete
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="planner-time">
                            <Clock3 size={15} />
                            {item.start_time} – {item.end_time}
                          </div>

                          <div className="planner-event-row">
                            <div>
                              <h3>{item.title}</h3>

                              {item.description && (
                                <p>{item.description}</p>
                              )}

                              {item.type === 'break' && (
                                <span className="planner-break-tag">
                                  BREAK
                                </span>
                              )}
                            </div>

                            <button
                              className="planner-edit-btn"
                              onClick={() => setEditingIndex(index)}
                              aria-label={`Edit ${item.title}`}
                            >
                              <Pencil size={16} />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="planner-result-actions">
                <button
                  className="planner-add-btn"
                  onClick={addItem}
                >
                  <Plus size={16} />
                  Add item
                </button>

                <button
                  className="planner-save-btn"
                  onClick={saveSchedule}
                >
                  <Save size={16} />
                  Save changes
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}