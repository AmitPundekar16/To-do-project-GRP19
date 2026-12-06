import type { Priority, Task, TaskStatus, UserRole } from '../types'

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

type AuthResponse = {
  access_token: string
  token_type: string
  role: UserRole
}

export type AdminUser = {
  id: number
  name: string
  email: string
  role: UserRole
  created_at: string | null
}

export type AdminTask = {
  id: number
  user_id: number
  title: string
  description: string | null
  status: string
  priority: string
  due_date: string | null
  created_at: string
}

export type AdminStats = {
  total_registered_users: number
  total_users: number
  total_admins: number
  total_tasks: number
  completed_tasks: number
  pending_tasks: number
}

export type AiProvider = 'gemini' | 'groq'

export type AiAssistantResponse = {
  provider: AiProvider
  model: string
  result: string
  elapsed_ms: number
}

type ApiTask = {
  id: number
  title: string
  description: string | null
  status: 'pending' | 'completed'
  priority: 'low' | 'medium' | 'high'
  due_date: string | null
}

type TaskInput = Omit<Task, 'id'>
export type ProviderResult = {
  report: string
  response_time_seconds: number
}

export type ProgressComparison = {
  previous_percentage: number | null
  current_percentage: number
  percentage_delta: number | null
  work_completed_since_previous: string
  improvements_noticed: string
  remaining_work: string
}

export type StructuredProgressReport = {
  progress_summary: string
  progress_evaluation: 'On Track' | 'Needs Improvement' | 'Falling Behind'
  strengths: string[]
  areas_for_improvement: string[]
  personalized_suggestions: string[]
  recommended_next_steps: string[]
  estimated_completion_time: string
  challenge_solutions: string[]
  comparison: ProgressComparison | null
}

export type ProgressCheckResponse = {
  log_id: number
  task_title: string
  task_description: string | null
  provider: 'gemini' | 'grok' | 'both'
  progress_percentage: number
  previous_percentage: number | null
  challenges: string | null
  gemini?: ProviderResult
  grok?: ProviderResult
  structured_report?: StructuredProgressReport | null
  created_at: string
}

export type MilestoneItem = {
  id: number
  task_id: number
  title: string
  is_completed: boolean
  created_at: string
}

export type MilestoneStats = {
  total: number
  completed: number
  remaining: number
  percentage: number
}

export type ProgressHistoryItem = {
  id: number
  progress_percentage: number
  previous_percentage: number | null
  progress_update: string
  challenges: string | null
  provider: string
  gemini_report: string | null
  gemini_time_seconds: number | null
  grok_report: string | null
  grok_time_seconds: number | null
  structured_report: StructuredProgressReport | null
  created_at: string
}

export type TaskProgressDetails = {
  task_id: number
  latest_percentage: number
  previous_percentage: number | null
  history: ProgressHistoryItem[]
  milestones: MilestoneItem[]
  milestone_stats: MilestoneStats
}

export type FocusMode = 'focus' | 'break'
export type FocusSessionStatus = 'running' | 'paused' | 'completed' | 'reset'

export type FocusSession = {
  id: number
  user_id: number
  task_id: number | null
  task_title: string | null
  mode: FocusMode
  duration_seconds: number
  elapsed_seconds: number
  status: FocusSessionStatus
  started_at: string
  completed_at: string | null
  created_at: string
}

export type FocusTaskSummary = {
  task_id: number
  task_title: string
  focus_seconds: number
  sessions_count: number
}

export type FocusSummary = {
  today_focus_seconds: number
  today_break_seconds: number
  today_sessions_count: number
  week_focus_seconds: number
  week_break_seconds: number
  week_sessions_count: number
  total_focus_seconds: number
  total_break_seconds: number
  total_sessions_count: number
  completed_focus_sessions: number
  completed_break_sessions: number
  by_task: FocusTaskSummary[]
}

const priorities: Record<ApiTask['priority'], Priority> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
}

function getToken() {
  return localStorage.getItem('token') || sessionStorage.getItem('token')
}

async function send(path: string, options: RequestInit = {}) {
  const token = getToken()
  const isFormData = options.body instanceof FormData
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })

  if (!response.ok) {
    const body = await response.text()
    let message = body || response.statusText
    try {
      const parsed = JSON.parse(body)
      if (typeof parsed.detail === 'string') {
        message = parsed.detail
      } else if (Array.isArray(parsed.detail)) {
        message = parsed.detail
          .map((item: { msg?: string }) => item.msg)
          .filter(Boolean)
          .join(', ')
      }
    } catch {
      // Keep the response text when the server does not return JSON.
    }
    throw new Error(`API request failed (${response.status}): ${message}`)
  }

  return response
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await send(path, options)
  return response.json() as Promise<T>
}

function toTask(task: ApiTask): Task {
  return {
    id: task.id,
    title: task.title,
    description: task.description || '',
    status: task.status === 'completed' ? 'Completed' : 'Pending',
    priority: priorities[task.priority],
    dueDate: task.due_date || '',
  }
}

function taskFields(task: TaskInput) {
  return {
    title: task.title,
    description: task.description || null,
    priority: task.priority.toLowerCase(),
    due_date: task.dueDate || null,
  }
}

function toApiTask(task: TaskInput) {
  return {
    ...taskFields(task),
    status: task.status.toLowerCase(),
  }
}

export const api = {
  register: (name: string, email: string, password: string) =>
    request<AdminUser>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getCurrentUser: () => request<AdminUser>('/auth/me'),

  getAdminStats: () => request<AdminStats>('/admin/stats'),

  getAdminUsers: () => request<AdminUser[]>('/admin/users'),

  getAdminTasks: () => request<AdminTask[]>('/admin/tasks'),

  updateUserRole: (userId: number, role: UserRole) =>
    request<AdminUser>(`/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    }),

  deleteUser: async (userId: number) => {
    await send(`/admin/users/${userId}`, { method: 'DELETE' })
  },

  async getTasks() {
    const tasks = await request<ApiTask[]>('/tasks')
    return tasks.map(toTask)
  },

  async createTask(task: TaskInput) {
    const created = await request<ApiTask>('/tasks', {
      method: 'POST',
      body: JSON.stringify(taskFields(task)),
    })
    return toTask(created)
  },

  async updateTask(id: number, task: TaskInput) {
    const updated = await request<ApiTask>(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(toApiTask(task)),
    })
    return toTask(updated)
  },

  async updateStatus(id: number, status: TaskStatus) {
    const updated = await request<ApiTask>(`/tasks/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: status.toLowerCase() }),
    })
    return toTask(updated)
  },

  async deleteTask(id: number) {
    await send(`/tasks/${id}`, { method: 'DELETE' })
  },

  aiAssistant: (input: { goal: string; provider: AiProvider }) =>
    request<AiAssistantResponse>('/ai/assistant', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  checkProgress: (input: {
    task_id: number
    progress_update: string
    provider: 'gemini' | 'grok' | 'both'
    progress_percentage?: number
    challenges?: string
  }) =>
    request<ProgressCheckResponse>('/progress-checker/check', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  getTaskProgressDetails: (taskId: number) =>
    request<TaskProgressDetails>(`/progress-checker/tasks/${taskId}/details`),

  updateTaskPercentage: (taskId: number, progress_percentage: number) =>
    request<{ task_id: number; latest_percentage: number; previous_percentage: number | null }>(
      `/progress-checker/tasks/${taskId}/progress`,
      {
        method: 'PATCH',
        body: JSON.stringify({ progress_percentage }),
      },
    ),

  createMilestone: (taskId: number, title: string) =>
    request<MilestoneItem>(`/progress-checker/tasks/${taskId}/milestones`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),

  toggleMilestone: (milestoneId: number, is_completed: boolean) =>
    request<MilestoneItem>(`/progress-checker/milestones/${milestoneId}`, {
      method: 'PATCH',
      body: JSON.stringify({ is_completed }),
    }),

  deleteMilestone: async (milestoneId: number) => {
    await send(`/progress-checker/milestones/${milestoneId}`, { method: 'DELETE' })
  },

  createFocusSession: (input: {
    mode: FocusMode
    task_id?: number | null
    duration_seconds: number
    elapsed_seconds?: number
    status?: FocusSessionStatus
  }) =>
    request<FocusSession>('/focus/sessions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  updateFocusSession: (
    sessionId: number,
    input: {
      elapsed_seconds?: number
      status?: FocusSessionStatus
      task_id?: number | null
    },
  ) =>
    request<FocusSession>(`/focus/sessions/${sessionId}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),

  getFocusSessions: (limit = 20) =>
    request<FocusSession[]>(`/focus/sessions?limit=${limit}`),

  getFocusSummary: () => request<FocusSummary>('/focus/summary'),

  deleteFocusSession: async (sessionId: number) => {
    await send(`/focus/sessions/${sessionId}`, { method: 'DELETE' })
  },

  async extractFileText(file: File): Promise<{ filename: string; text: string }> {
    const form = new FormData()
    form.append('file', file)
    return request<{ filename: string; text: string }>('/ai/extract-text', {
      method: 'POST',
      body: form,
    })
  },

  async getClarifyQuestions(title: string, provider: 'groq' | 'gemini' = 'groq', dueDate = '') {
    const data = await request<{ questions: { question: string; options: string[] }[] }>('/ai/clarify', {
      method: 'POST',
      body: JSON.stringify({ title, provider, due_date: dueDate }),
    })
    return data.questions
  },

  async getBreakdown(title: string, provider: 'groq' | 'gemini' = 'groq', steps: number | null = null, context = '', dueDate = ''): Promise<string> {
    const data = await request<{ steps: string }>('/ai/breakdown', {
      method: 'POST',
      body: JSON.stringify({ title, provider, steps, context, due_date: dueDate }),
    })
    return data.steps
  },
}
