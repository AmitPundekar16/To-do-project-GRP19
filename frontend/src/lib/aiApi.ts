const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

export type PlanTask = { title: string; priority?: string }
export type Milestone = { title: string; weeks: string; tasks: PlanTask[] }
export type GoalPlan = {
  milestones: Milestone[]
  provider?: string
  model?: string
  seconds?: number
}
export type Provider = 'gemini' | 'groq'

function getToken() {
  return localStorage.getItem('token') || sessionStorage.getItem('token')
}

export async function generateGoalPlan(
  goal: string,
  hoursPerDay: number,
  provider: Provider
): Promise<GoalPlan> {
  const token = getToken()
  const response = await fetch(`${API_BASE_URL}/ai/goal-plan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ goal, hours_per_day: hoursPerDay, provider }),
  })

  if (!response.ok) {
    let message = response.statusText
    try {
      const body = await response.json()
      if (typeof body.detail === 'string') message = body.detail
    } catch {
      // keep the status text if the server did not send JSON
    }
    throw new Error(message)
  }

  return response.json() as Promise<GoalPlan>
}