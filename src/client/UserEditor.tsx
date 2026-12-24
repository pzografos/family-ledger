import { useState } from 'react'
import type { User } from '../shared/types.ts'
import { api } from './api.ts'
import { CredentialsForm } from './CredentialsForm.tsx'
import { Name } from './Name.tsx'

interface Props {
  users: User[]
  /** Reloads the users. */
  onChanged: () => Promise<void>
}

export function UserEditor({ users, onChanged }: Props) {
  async function run(change: Promise<void>) {
    await change
    await onChanged()
  }

  return (
    <>
      <section className="card">
        <p className="muted">
          Renaming also updates the expenses that user paid. Deleting leaves them as they are.
        </p>
        <ul className="categories">
          {users.map((user) => (
            <li key={user.id}>
              <Name
                name={user.name}
                onRename={(name) => run(api.renameUser(user.id, name))}
                onRemove={() => run(api.removeUser(user.id))}
              />
              <PasswordChange user={user} />
            </li>
          ))}
        </ul>
      </section>
      <CredentialsForm
        title="Add user"
        action="Add user"
        newPassword
        onSubmit={(name, password) => run(api.addUser(name, password))}
      />
    </>
  )
}

function PasswordChange({ user }: { user: User }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  async function save() {
    try {
      await api.setPassword(user.id, password)
      setPassword('')
      setOpen(false)
      setMessage('Password changed')
    } catch (e) {
      setMessage((e as Error).message)
    }
  }

  return (
    <form className="name" onSubmit={(e) => { e.preventDefault(); save() }}>
      {open ? (
        <>
          <input
            type="password"
            aria-label={`New password for ${user.name}`}
            placeholder="New password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            maxLength={200}
            required
            autoFocus
          />
          <button>Save</button>
          <button type="button" onClick={() => { setOpen(false); setPassword(''); setMessage('') }}>Cancel</button>
        </>
      ) : (
        <button
          type="button"
          className="link"
          aria-label={`Change password of ${user.name}`}
          onClick={() => { setOpen(true); setMessage('') }}
        >
          Change password
        </button>
      )}
      {message && <span className="muted" role="status">{message}</span>}
    </form>
  )
}
