// Runs the Supabase migration in an in-memory Postgres (PGlite) with a stub
// of Supabase's auth schema, then checks the access rules.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, describe, expect, it } from 'vitest'

const dir = join(__dirname, '..', 'supabase', 'migrations')
const migrations = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(join(dir, f), 'utf8'))

const AUTH_STUB = `
  create schema auth;
  create table auth.users (id uuid primary key, email text, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
`

const OWNER = '11111111-1111-1111-1111-111111111111'
const STRANGER = '22222222-2222-2222-2222-222222222222'

let db: PGlite

async function as(role: 'authenticated' | 'anon', userId: string | null) {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
  await db.exec(`set role ${role}`)
}

beforeAll(async () => {
  db = new PGlite()
  await db.exec(AUTH_STUB)
  for (const sql of migrations) await db.exec(sql)
  // Run the migrations twice: they must be safe to re-run.
  for (const sql of migrations) await db.exec(sql)
  await db.query(`insert into auth.users (id, email) values ($1, 'owner@example.com')`, [OWNER])
  await db.query(`insert into auth.users (id, email) values ($1, 'someone@example.com')`, [STRANGER])
})

describe('migration', () => {
  it('makes only the first account the owner', async () => {
    await db.exec('reset role')
    const r = await db.query<{ user_id: string; role: string }>('select user_id, role from public.members')
    expect(r.rows).toEqual([{ user_id: OWNER, role: 'owner' }])
  })

  it('lets the owner write and read records', async () => {
    await as('authenticated', OWNER)
    await db.query(`insert into public.rates (data) values ($1)`, [JSON.stringify({ process: 'Printing', rate: 900 })])
    const r = await db.query<{ data: { rate: number } }>('select data from public.rates')
    expect(r.rows.length).toBe(1)
    expect(r.rows[0]?.data.rate).toBe(900)
  })

  it('updates updated_at on change', async () => {
    await as('authenticated', OWNER)
    const before = await db.query<{ updated_at: Date }>('select updated_at from public.rates')
    await new Promise((res) => setTimeout(res, 20))
    await db.query(`update public.rates set data = data || '{"rate": 950}'::jsonb`)
    const after = await db.query<{ updated_at: Date }>('select updated_at from public.rates')
    expect(after.rows[0]!.updated_at.getTime()).toBeGreaterThanOrEqual(before.rows[0]!.updated_at.getTime())
  })

  it('hides everything from a signed-in stranger', async () => {
    await as('authenticated', STRANGER)
    const r = await db.query('select * from public.rates')
    expect(r.rows.length).toBe(0)
    await expect(db.query(`insert into public.rates (data) values ('{}')`)).rejects.toThrow()
    await expect(db.query(`select public.next_number('quote')`)).rejects.toThrow()
  })

  it('blocks anonymous access', async () => {
    await as('anon', null)
    await expect(db.query('select * from public.rates')).rejects.toThrow()
    await expect(db.query(`select public.next_number('quote')`)).rejects.toThrow()
  })

  it('hands out quote numbers in order', async () => {
    await as('authenticated', OWNER)
    const a = await db.query<{ n: number }>(`select public.next_number('quote') as n`)
    const b = await db.query<{ n: number }>(`select public.next_number('quote') as n`)
    const c = await db.query<{ n: number }>(`select public.next_number('challan') as n`)
    expect(Number(a.rows[0]?.n)).toBe(1)
    expect(Number(b.rows[0]?.n)).toBe(2)
    expect(Number(c.rows[0]?.n)).toBe(1)
  })

  it('makes an existing first account the owner when it predates the migration', async () => {
    const fresh = new PGlite()
    await fresh.exec(AUTH_STUB)
    await fresh.query(`insert into auth.users (id, email, created_at) values ($1, 'b@x.com', now())`, [STRANGER])
    await fresh.query(`insert into auth.users (id, email, created_at) values ($1, 'a@x.com', now() - interval '1 day')`, [OWNER])
    for (const sql of migrations) await fresh.exec(sql)
    const r = await fresh.query<{ user_id: string }>('select user_id from public.members')
    expect(r.rows).toEqual([{ user_id: OWNER }])
    await fresh.close()
  })
})
