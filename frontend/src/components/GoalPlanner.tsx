import { useState } from 'react'
import { Plus, Sparkles } from 'lucide-react'
import { api } from '../lib/api'
import { generateGoalPlan, type GoalPlan } from '../lib/aiApi'
import type { Priority } from '../types'
import './GoalPlanner.css'

const priorityMap: Record<string, Priority> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
}

export default function GoalPlanner() {
  const [goal, setGoal] = useState('')
  const [hours, setHours] = useState(1)
  const [plan, setPlan] = useState<GoalPlan | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function handleGenerate() {
    setError('')
    setPlan(null)
    setLoading(true)
    try {
      setPlan(await generateGoalPlan(goal.trim(), hours))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  async function handleAddAll() {
    if (!plan) return
    setError('')
    setSaving(true)
    try {
      for (const milestone of plan.milestones) {
        for (const task of milestone.tasks) {
          const key = (task.priority ?? 'medium').toLowerCase()
          await api.createTask({
            title: task.title,
            description: `${milestone.title} (Weeks ${milestone.weeks})`,
            status: 'Pending',
            priority: priorityMap[key] ?? 'Medium',
            dueDate: '',
          })
        }
      }
      window.location.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the tasks')
      setSaving(false)
    }
  }

  return (
    <section className="dashboard-card goal-planner">
      <div className="section-heading">
        <div>
          <h2>AI Goal Planner</h2>
          <p>Enter a long-term goal and get a roadmap of milestones and tasks.</p>
        </div>
      </div>

      <div className="goal-planner-form">
        <input
          type="text"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="e.g. Learn Python in 2 months"
          maxLength={300}
        />
        <label className="goal-hours">
          <input
            type="number"
            min={0.5}
            max={12}
            step={0.5}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
          />
          hours/day
        </label>
        <button
          className="primary-btn"
          onClick={handleGenerate}
          disabled={loading || goal.trim().length < 5}
        >
          <Sparkles size={17} />
          {loading ? 'Generating...' : 'Generate plan'}
        </button>
      </div>

      {loading && (
        <p className="goal-hint">Building your plan. This can take up to 20 seconds.</p>
      )}
      {error && <p className="goal-error">{error}</p>}

      {plan && (
        <div>
          {plan.milestones.map((milestone, index) => (
            <div className="goal-milestone" key={index}>
              <h3>
                {milestone.title} <span>(Weeks {milestone.weeks})</span>
              </h3>
              <ul>
                {milestone.tasks.map((task, i) => (
                  <li key={i}>{task.title}</li>
                ))}
              </ul>
            </div>
          ))}
          <div className="goal-actions">
            <button
              className="primary-btn"
              onClick={handleAddAll}
              disabled={saving}
            >
              <Plus size={17} />
              {saving ? 'Adding...' : 'Add all as tasks'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}