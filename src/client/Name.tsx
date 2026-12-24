import { useState } from 'react'
import type { FormEvent } from 'react'

interface NameProps {
  name: string
  onRename: (name: string) => Promise<void>
  onRemove: () => Promise<void>
}

/** A name with buttons to rename and delete it. */
export function Name({ name, onRename, onRemove }: NameProps) {
  const [renaming, setRenaming] = useState(false)
  const [error, setError] = useState('')

  async function rename(newName: string) {
    await onRename(newName)
    setRenaming(false)
  }

  function remove() {
    if (!confirm(`Delete ${name}? Expenses that use it stay as they are.`)) return
    onRemove().catch((e: Error) => setError(e.message))
  }

  if (renaming) {
    return (
      <NameForm
        label={`New name for ${name}`}
        initial={name}
        action="Save"
        onSubmit={rename}
        onCancel={() => setRenaming(false)}
      />
    )
  }
  return (
    <div className="name">
      <span>{name}</span>
      <button className="link" aria-label={`Rename ${name}`} onClick={() => setRenaming(true)}>Rename</button>
      <button className="link danger" aria-label={`Delete ${name}`} onClick={remove}>Delete</button>
      {error && <span className="error" role="alert">{error}</span>}
    </div>
  )
}

interface NameFormProps {
  label: string
  placeholder?: string
  initial?: string
  action: string
  onSubmit: (name: string) => Promise<void>
  onCancel?: () => void
}

export function NameForm({ label, placeholder, initial = '', action, onSubmit, onCancel }: NameFormProps) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    try {
      await onSubmit(name.trim())
      setName('')
      setError('')
    } catch (e) {
      setError((e as Error).message)
    }
  }

  return (
    <form className="name" onSubmit={submit}>
      <input
        aria-label={label}
        placeholder={placeholder}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={100}
        required
        autoFocus={onCancel !== undefined}
      />
      <button>{action}</button>
      {onCancel && <button type="button" onClick={onCancel}>Cancel</button>}
      {error && <span className="error" role="alert">{error}</span>}
    </form>
  )
}
