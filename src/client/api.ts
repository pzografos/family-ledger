import type { Category, DateRange, Expense, ExpenseInput, GroupBy, Session, SummaryRow, User } from '../shared/types.ts'

async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api${path}`, {
    method,
    ...(body !== undefined && {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  })
  // The session is gone, for example after a restart. Reloading shows the login.
  if (response.status === 401 && path !== '/session') location.reload()
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(error?.message ?? `Request failed (${response.status})`)
  }
  return response.status === 204 ? (undefined as T) : response.json()
}

function query(range: DateRange, extra: Record<string, string> = {}) {
  const params = new URLSearchParams(extra)
  if (range.from) params.set('from', range.from)
  if (range.to) params.set('to', range.to)
  return params
}

export const api = {
  session: () => request<Session>('/session'),
  login: (name: string, password: string) => request<void>('/session', 'POST', { name, password }),
  logout: () => request<void>('/session', 'DELETE'),
  users: () => request<User[]>('/users'),
  addUser: (name: string, password: string) => request<void>('/users', 'POST', { name, password }),
  renameUser: (id: number, name: string) => request<void>(`/users/${id}`, 'PUT', { name }),
  setPassword: (id: number, password: string) => request<void>(`/users/${id}/password`, 'PUT', { password }),
  removeUser: (id: number) => request<void>(`/users/${id}`, 'DELETE'),
  list: (range: DateRange) => request<Expense[]>(`/expenses?${query(range)}`),
  summary: (range: DateRange, groupBy: GroupBy) =>
    request<SummaryRow[]>(`/summary?${query(range, { groupBy })}`),
  add: (input: ExpenseInput) => request<Expense>('/expenses', 'POST', input),
  update: (id: number, input: ExpenseInput) => request<Expense>(`/expenses/${id}`, 'PUT', input),
  remove: (id: number) => request<void>(`/expenses/${id}`, 'DELETE'),
  categories: () => request<Category[]>('/categories'),
  addCategory: (name: string) => request<void>('/categories', 'POST', { name }),
  renameCategory: (id: number, name: string) => request<void>(`/categories/${id}`, 'PUT', { name }),
  removeCategory: (id: number) => request<void>(`/categories/${id}`, 'DELETE'),
  addSubcategory: (categoryId: number, name: string) =>
    request<void>(`/categories/${categoryId}/subcategories`, 'POST', { name }),
  renameSubcategory: (id: number, name: string) => request<void>(`/subcategories/${id}`, 'PUT', { name }),
  removeSubcategory: (id: number) => request<void>(`/subcategories/${id}`, 'DELETE'),
}
