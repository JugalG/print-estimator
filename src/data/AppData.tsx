import { notifications } from '@mantine/notifications'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { newId, type Store } from '../lib/store'
import { buildSeed, DEFAULT_SETTINGS } from './seed'
import { COLLECTIONS, type BaseRecord, type Collection, type CollectionMap, type Settings } from './types'

type State = { [K in Collection]: CollectionMap[K][] }

const EMPTY: State = {
  facilities: [],
  rates: [],
  materials: [],
  labour: [],
  transport_presets: [],
  cost_factors: [],
  message_templates: [],
  estimates: [],
  clients: [],
  settings: [],
}

interface SaveOptions {
  /** Keep the "Sample" badge (used when seeding). */
  keepSample?: boolean
  quiet?: boolean
}

interface AppDataValue {
  store: Store
  data: State
  settings: Settings
  factors: Record<string, number>
  save<K extends Collection>(c: K, records: CollectionMap[K] | CollectionMap[K][], opts?: SaveOptions): Promise<boolean>
  remove(c: Collection, id: string): Promise<boolean>
  nextNumber(series: string): Promise<number>
  isStale(r: BaseRecord): boolean
}

const Ctx = createContext<AppDataValue | null>(null)

// One load per store, shared by every caller (React runs effects twice in development).
const loads = new WeakMap<Store, Promise<State>>()

function loadAll(store: Store): Promise<State> {
  const hit = loads.get(store)
  if (hit) return hit
  const p = (async () => {
    const lists = await Promise.all(COLLECTIONS.map((c) => store.list(c)))
    const next = { ...EMPTY } as Record<Collection, BaseRecord[]>
    COLLECTIONS.forEach((c, i) => (next[c] = lists[i] as BaseRecord[]))
    // First start: fill empty collections with sample data.
    if (next.settings.length === 0) {
      const seed = buildSeed() as unknown as Record<Collection, BaseRecord[]>
      for (const c of COLLECTIONS) {
        if (next[c].length === 0 && seed[c].length > 0) {
          await store.upsert(c, seed[c])
          next[c] = seed[c]
        }
      }
    }
    return next as unknown as State
  })()
  p.catch(() => loads.delete(store))
  loads.set(store, p)
  return p
}

export function useAppData(): AppDataValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAppData outside AppDataProvider')
  return v
}

function fail(message: string, e: unknown) {
  notifications.show({ color: 'red', title: message, message: e instanceof Error ? e.message : String(e) })
}

export function AppDataProvider({ store, children, loading }: { store: Store; children: ReactNode; loading: ReactNode }) {
  const [data, setData] = useState<State>(EMPTY)
  const [ready, setReady] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    loadAll(store)
      .then((next) => {
        if (!cancelled) {
          setData(next)
          setReady(true)
        }
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : String(e))
      })
    return () => {
      cancelled = true
    }
  }, [store])

  const save = useCallback(
    async <K extends Collection>(c: K, records: CollectionMap[K] | CollectionMap[K][], opts?: SaveOptions) => {
      const now = new Date().toISOString()
      const list = (Array.isArray(records) ? records : [records]).map((r) => {
        const out = { ...r, updatedAt: now } as CollectionMap[K]
        if (!opts?.keepSample) delete (out as BaseRecord).sample
        return out
      })
      setData((d) => {
        const rows = [...(d[c] as CollectionMap[K][])]
        for (const r of list) {
          const i = rows.findIndex((x) => x.id === r.id)
          if (i >= 0) rows[i] = r
          else rows.push(r)
        }
        return { ...d, [c]: rows }
      })
      try {
        await store.upsert(c, list)
        return true
      } catch (e) {
        fail('Could not save', e)
        try {
          const fresh = await store.list(c)
          setData((d) => ({ ...d, [c]: fresh }))
        } catch {
          /* keep local state */
        }
        return false
      }
    },
    [store],
  )

  const remove = useCallback(
    async (c: Collection, id: string) => {
      setData((d) => ({ ...d, [c]: (d[c] as BaseRecord[]).filter((x) => x.id !== id) }))
      try {
        await store.remove(c, id)
        return true
      } catch (e) {
        fail('Could not delete', e)
        return false
      }
    },
    [store],
  )

  const nextNumber = useCallback((series: string) => store.nextNumber(series), [store])

  const [fallbackId] = useState(newId)
  const settings: Settings = useMemo(() => {
    const s0 = data.settings[0]
    return s0 ? { ...DEFAULT_SETTINGS, ...s0 } : { ...DEFAULT_SETTINGS, id: fallbackId }
  }, [data.settings, fallbackId])

  const factors = useMemo(() => {
    const out: Record<string, number> = {}
    for (const f of data.cost_factors) if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(f.key)) out[f.key] = Number(f.value) || 0
    return out
  }, [data.cost_factors])

  const isStale = useCallback(
    (r: BaseRecord) => {
      if (!r.updatedAt) return false
      const age = Date.now() - new Date(r.updatedAt).getTime()
      return age > settings.staleDays * 86400000
    },
    [settings.staleDays],
  )

  const value = useMemo<AppDataValue>(
    () => ({ store, data, settings, factors, save, remove, nextNumber, isStale }),
    [store, data, settings, factors, save, remove, nextNumber, isStale],
  )

  if (loadError)
    return (
      <div style={{ padding: 24, fontFamily: 'sans-serif' }}>
        <h3>Could not load data</h3>
        <p>{loadError}</p>
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    )
  if (!ready) return <>{loading}</>
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
