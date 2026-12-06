
export type Priority = 'High' | 'Medium' | 'Low'
export type TaskStatus = 'Pending' | 'Completed'
export type UserRole = 'user' | 'admin'

export type AppPage =
  | 'dashboard'
  | 'tasks'
  | 'focus-timer'
  | 'reports'
  | 'calendar'
  | 'assistant'
  | 'daily-planner'
  | 'breakdown'
  | 'progress-checker'
  | 'admin-dashboard'
  | 'admin-users'
  | 'admin-tasks'

export type Task = {
  id: number
  title: string
  description?: string
  dueDate: string
  priority: Priority
  status: TaskStatus
}
