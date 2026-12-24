import { useEffect, useState } from 'react'
import type { Session } from '../shared/types.ts'
import { api } from './api.ts'
import { App } from './App.tsx'
import { CredentialsForm } from './CredentialsForm.tsx'

/** Shows the app once someone is logged in. */
export function Login() {
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState('')

  const loadSession = () => api.session().then(setSession)

  useEffect(() => {
    loadSession().catch((e: Error) => setError(e.message))
  }, [])

  if (session?.user) return <App user={session.user} onSessionChanged={loadSession} />

  async function logIn(name: string, password: string) {
    if (session?.needsSetup) await api.addUser(name, password)
    await api.login(name, password)
    await loadSession()
  }

  return (
    <main>
      <h1>Family Ledger</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {session && (session.needsSetup ? (
        <CredentialsForm
          title="Create the first user"
          hint="You can add the rest of the family afterwards."
          action="Create user"
          newPassword
          onSubmit={logIn}
        />
      ) : (
        <CredentialsForm title="Log in" action="Log in" onSubmit={logIn} />
      ))}
    </main>
  )
}
