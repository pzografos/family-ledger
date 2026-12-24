import { useState } from 'react'
import type { FormEvent } from 'react'

interface Props {
  title: string
  hint?: string
  action: string
  /** Whether the password is being chosen rather than entered. */
  newPassword?: boolean
  onSubmit: (name: string, password: string) => Promise<void>
}

export function CredentialsForm({ title, hint, action, newPassword = false, onSubmit }: Props) {
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    try {
      await onSubmit(name.trim(), password)
      setName('')
      setPassword('')
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <form className="card credentials" onSubmit={submit}>
      <h2>{title}</h2>
      {hint && <p className="muted">{hint}</p>}
      <label>
        Name
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoComplete={newPassword ? 'off' : 'username'}
          maxLength={100}
          required
        />
      </label>
      <label>
        Password
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete={newPassword ? 'new-password' : 'current-password'}
          maxLength={200}
          required
        />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button className="primary">{action}</button>
      </div>
    </form>
  )
}
