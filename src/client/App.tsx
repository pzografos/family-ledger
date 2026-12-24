import { useEffect, useState } from 'react'
import { formatEuros } from '../shared/money.ts'
import { GROUP_BY, PAYMENT_LABELS } from '../shared/types.ts'
import type { Category, DateRange, Expense, ExpenseInput, GroupBy, SummaryRow, User } from '../shared/types.ts'
import { api } from './api.ts'
import { CategoryEditor } from './CategoryEditor.tsx'
import { monthRange, yearRange } from './dates.ts'
import { ExpenseForm } from './ExpenseForm.tsx'
import { UserEditor } from './UserEditor.tsx'

const GROUP_LABELS: Record<GroupBy, string> = { category: 'Category', subcategory: 'Subcategory', person: 'Person', month: 'Month' }

interface Props {
  /** Who is logged in */
  user: User
  onSessionChanged: () => Promise<void>
}

export function App({ user, onSessionChanged }: Props) {
  const [users, setUsers] = useState<User[] | null>(null)
  const [categories, setCategories] = useState<Category[] | null>(null)
  const [page, setPage] = useState<'expenses' | 'categories' | 'users'>('expenses')
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()))
  const [groupBy, setGroupBy] = useState<GroupBy>('category')
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [summary, setSummary] = useState<SummaryRow[]>([])
  const [editing, setEditing] = useState<Expense | null>(null)
  const [error, setError] = useState('')
  const [version, setVersion] = useState(0)

  const reload = () => setVersion((v) => v + 1)

  const loadCategories = () => api.categories().then(setCategories)

  const loadUsers = () => api.users().then(setUsers)

  useEffect(() => {
    Promise.all([loadUsers(), loadCategories()]).catch((e: Error) => setError(e.message))
  }, [])

  useEffect(() => {
    // Ignore a response that arrives after the range or grouping has changed again.
    let stale = false
    Promise.all([api.list(range), api.summary(range, groupBy)]).then(
      ([list, rows]) => {
        if (stale) return
        setExpenses(list)
        setSummary(rows)
        setError('')
      },
      (e: Error) => {
        if (!stale) setError(e.message)
      },
    )
    return () => {
      stale = true
    }
  }, [range, groupBy, version])

  async function save(input: ExpenseInput) {
    if (editing) await api.update(editing.id, input)
    else await api.add(input)
    setEditing(null)
    reload()
  }

  async function remove(expense: Expense) {
    if (!confirm(`Delete ${formatEuros(expense.amountCents)} for ${expense.category} on ${expense.date}?`)) return
    try {
      await api.remove(expense.id)
      if (editing?.id === expense.id) setEditing(null)
      reload()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  function open(next: typeof page) {
    setEditing(null)
    setPage(next)
    reload()
  }

  async function logOut() {
    try {
      await api.logout()
      await onSessionChanged()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (page !== 'expenses' && categories && users) {
    return (
      <main>
        <header className="top">
          <h1>{page === 'categories' ? 'Categories' : 'Users'}</h1>
          <button onClick={() => open('expenses')}>Back to expenses</button>
        </header>
        {page === 'categories' ? (
          <CategoryEditor categories={categories} onChanged={loadCategories} />
        ) : (
          // The session holds the current user's name, which may be the one that changed.
          <UserEditor users={users} onChanged={async () => { await Promise.all([loadUsers(), onSessionChanged()]) }} />
        )}
      </main>
    )
  }

  const total = summary.reduce((sum, row) => sum + row.totalCents, 0)
  const now = new Date()

  return (
    <main>
      <header className="top">
        <h1>Family Ledger</h1>
        <div className="actions">
          <button onClick={() => open('categories')}>Edit categories</button>
          <button onClick={() => open('users')}>Edit users</button>
          <button onClick={logOut}>Log out {user.name}</button>
        </div>
      </header>
      {error && <p className="error" role="alert">{error}</p>}

      {users && categories && (
        <ExpenseForm
          key={editing?.id ?? 'new'}
          user={user}
          users={users}
          categories={categories}
          editing={editing}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}

      <section className="period" aria-label="Period">
        <label>
          From
          <input type="date" value={range.from ?? ''} onChange={(e) => setRange({ ...range, from: e.target.value })} />
        </label>
        <label>
          To
          <input type="date" value={range.to ?? ''} onChange={(e) => setRange({ ...range, to: e.target.value })} />
        </label>
        <button onClick={() => setRange(monthRange(now))}>This month</button>
        <button onClick={() => setRange(monthRange(now, -1))}>Last month</button>
        <button onClick={() => setRange(yearRange(now))}>This year</button>
        <button onClick={() => setRange({})}>All</button>
      </section>

      <section className="card">
        <header>
          <h2>Summary</h2>
          <label className="inline">
            Group by
            <select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)}>
              {GROUP_BY.map((g) => <option key={g} value={g}>{GROUP_LABELS[g]}</option>)}
            </select>
          </label>
        </header>
        <table>
          <thead>
            <tr><th>{GROUP_LABELS[groupBy]}</th><th className="num">Expenses</th><th className="num">Total</th></tr>
          </thead>
          <tbody>
            {summary.map((row) => (
              <tr key={row.key}>
                <td>{row.key}</td>
                <td className="num">{row.count}</td>
                <td className="num">{formatEuros(row.totalCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th>Total</th><td className="num">{expenses.length}</td><td className="num">{formatEuros(total)}</td></tr>
          </tfoot>
        </table>
      </section>

      <section className="card">
        <h2>Expenses</h2>
        {expenses.length === 0 ? (
          <p className="muted">No expenses in this period.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Date</th><th>Category</th><th>Subcategory</th><th>Paid by</th><th>Payment</th><th>Note</th><th className="num">Amount</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <tr key={expense.id} className={editing?.id === expense.id ? 'editing' : undefined}>
                  <td className="nowrap">{expense.date}</td>
                  <td>{expense.category}</td>
                  <td>{expense.subcategory}</td>
                  <td>{expense.paidBy}</td>
                  <td>{PAYMENT_LABELS[expense.paymentMethod]}</td>
                  <td className="note">{expense.note}</td>
                  <td className="num">{formatEuros(expense.amountCents)}</td>
                  <td className="num nowrap">
                    <button className="link" onClick={() => { setEditing(expense); scrollTo({ top: 0 }) }}>Edit</button>
                    <button className="link danger" onClick={() => remove(expense)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  )
}
