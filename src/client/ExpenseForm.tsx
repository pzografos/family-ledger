import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { parseEuros } from '../shared/money.ts'
import { PAYMENT_LABELS, PAYMENT_METHODS } from '../shared/types.ts'
import type { Category, Expense, ExpenseInput, PaymentMethod, User } from '../shared/types.ts'
import { isoDate } from './dates.ts'

interface Props {
  /** Who is logged in */
  user: User
  users: User[]
  categories: Category[]
  editing: Expense | null
  onSave: (input: ExpenseInput) => Promise<void>
  onCancel: () => void
}

/** Keeps a name selectable when it was removed after being used. */
const withCurrent = (names: string[], current?: string) =>
  current && !names.includes(current) ? [...names, current] : names

export function ExpenseForm({ user, users, categories, editing, onSave, onCancel }: Props) {
  const [date, setDate] = useState(editing?.date ?? isoDate(new Date()))
  const [amount, setAmount] = useState(editing ? (editing.amountCents / 100).toFixed(2) : '')
  const [category, setCategory] = useState(editing?.category ?? categories[0]?.name ?? '')
  const [subcategory, setSubcategory] = useState(editing?.subcategory ?? '')
  const [paidBy, setPaidBy] = useState(editing?.paidBy ?? user.name)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(editing?.paymentMethod ?? 'card')
  const [note, setNote] = useState(editing?.note ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const amountInput = useRef<HTMLInputElement>(null)

  const inOriginalCategory = editing?.category === category
  const subcategories = withCurrent(
    categories.find((c) => c.name === category)?.subcategories.map((s) => s.name) ?? [],
    inOriginalCategory ? editing.subcategory : undefined,
  )
  // An expense logged before its category had subcategories may stay without one.
  const mayBeBlank = inOriginalCategory && editing.subcategory === ''

  async function submit(event: FormEvent) {
    event.preventDefault()
    const amountCents = parseEuros(amount)
    if (amountCents === null) {
      setError('Enter an amount such as 12.50, up to 1,000,000.')
      amountInput.current?.focus()
      return
    }
    setError('')
    setSaving(true)
    try {
      await onSave({ date, amountCents, category, subcategory, paidBy, paymentMethod, note: note.trim() })
      // The other fields stay, which helps when entering several in a row.
      setAmount('')
      setNote('')
      amountInput.current?.focus()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>{editing ? 'Edit expense' : 'Add expense'}</h2>
      <div className="fields">
        <label>
          Amount (€)
          <input
            ref={amountInput}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="0.00"
            required
            autoFocus
          />
        </label>
        <label>
          Payment
          <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>{PAYMENT_LABELS[m]}</option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label>
          Category
          <select value={category} onChange={(e) => { setCategory(e.target.value); setSubcategory('') }} required>
            {withCurrent(categories.map((c) => c.name), editing?.category).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Subcategory
          <select
            value={subcategory}
            onChange={(e) => setSubcategory(e.target.value)}
            disabled={subcategories.length === 0}
            required={!mayBeBlank}
          >
            <option value="">{subcategories.length === 0 || mayBeBlank ? 'None' : 'Choose…'}</option>
            {subcategories.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Paid by
          <select value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {withCurrent(users.map((u) => u.name), editing?.paidBy).map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <label className="wide">
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="primary" disabled={saving}>{editing ? 'Save changes' : 'Add expense'}</button>
        {editing && <button type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}
