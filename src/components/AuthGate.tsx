import { Alert, Button, Center, Loader, Paper, PasswordInput, Stack, Text, TextInput, Title } from '@mantine/core'
import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'

export function FullLoader() {
  return (
    <Center h="100vh">
      <Loader />
    </Center>
  )
}

type Access = 'checking' | 'member' | 'denied'

/** Signs the owner in. Without Supabase settings the app runs in local demo mode. */
export function AuthGate({ children }: { children: (signOut: (() => void) | null) => ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [access, setAccess] = useState<Access>('checking')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (!supabase || !userId) return
    setAccess('checking')
    supabase
      .from('members')
      .select('role')
      .eq('user_id', userId)
      .maybeSingle()
      .then(({ data, error }) => setAccess(!error && data ? 'member' : 'denied'))
  }, [userId])

  if (!supabase) return <>{children(null)}</>
  if (session === undefined) return <FullLoader />
  if (!session) return <Login />
  const signOut = () => {
    supabase?.auth.signOut()
  }
  if (access === 'checking') return <FullLoader />
  if (access === 'denied')
    return (
      <Center h="100vh" p="md">
        <Paper withBorder p="xl" maw={420}>
          <Stack>
            <Title order={3}>No access yet</Title>
            <Text>
              {session.user.email} is signed in but is not a member of this workspace. Ask the owner to add this
              account.
            </Text>
            <Button variant="default" onClick={signOut}>
              Sign out
            </Button>
          </Stack>
        </Paper>
      </Center>
    )
  return <>{children(signOut)}</>
}

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) setError(error.message)
  }

  return (
    <Center mih="100vh" p="md">
      <Paper withBorder shadow="sm" p="xl" w="100%" maw={400}>
        <form onSubmit={submit}>
          <Stack>
            <div>
              <Title order={2}>Print Estimator</Title>
              <Text c="dimmed" size="sm">
                Sign in to continue
              </Text>
            </div>
            {error && <Alert color="red">{error}</Alert>}
            <TextInput
              label="Email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
            <PasswordInput
              label="Password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
            />
            <Button type="submit" loading={busy}>
              Sign in
            </Button>
          </Stack>
        </form>
      </Paper>
    </Center>
  )
}
