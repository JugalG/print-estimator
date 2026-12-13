// Where data lives. In production this is Supabase; with no Supabase
// settings (local development and tests) it is the browser's localStorage.

import type { SupabaseClient } from '@supabase/supabase-js'
import type { BaseRecord, Collection } from '../data/types'

export interface Store {
  readonly kind: 'supabase' | 'local'
  list(c: Collection): Promise<BaseRecord[]>
  upsert(c: Collection, records: BaseRecord[]): Promise<void>
  remove(c: Collection, id: string): Promise<void>
  nextNumber(series: string): Promise<number>
}

export function newId(): string {
  return crypto.randomUUID()
}

export class LocalStore implements Store {
  readonly kind = 'local' as const
  private readonly prefix: string
  constructor(prefix = 'pe') {
    this.prefix = prefix
  }

  private read(c: Collection): BaseRecord[] {
    try {
      const raw = localStorage.getItem(`${this.prefix}:${c}`)
      return raw ? (JSON.parse(raw) as BaseRecord[]) : []
    } catch {
      return []
    }
  }

  private write(c: Collection, rows: BaseRecord[]) {
    localStorage.setItem(`${this.prefix}:${c}`, JSON.stringify(rows))
  }

  async list(c: Collection) {
    return this.read(c)
  }

  async upsert(c: Collection, records: BaseRecord[]) {
    const rows = this.read(c)
    for (const r of records) {
      const i = rows.findIndex((x) => x.id === r.id)
      if (i >= 0) rows[i] = r
      else rows.push(r)
    }
    this.write(c, rows)
  }

  async remove(c: Collection, id: string) {
    this.write(
      c,
      this.read(c).filter((x) => x.id !== id),
    )
  }

  async nextNumber(series: string) {
    const key = `${this.prefix}:counter:${series}`
    let v = 0
    try {
      v = Number(localStorage.getItem(key) ?? '0') || 0
    } catch {
      v = 0
    }
    v += 1
    localStorage.setItem(key, String(v))
    return v
  }
}

interface Row {
  id: string
  data: Record<string, unknown>
  updated_at: string
}

export class SupabaseStore implements Store {
  readonly kind = 'supabase' as const
  private readonly sb: SupabaseClient
  constructor(sb: SupabaseClient) {
    this.sb = sb
  }

  async list(c: Collection) {
    const all: BaseRecord[] = []
    const page = 1000
    for (let from = 0; ; from += page) {
      const { data, error } = await this.sb
        .from(c)
        .select('id, data, updated_at')
        .order('created_at', { ascending: true })
        .range(from, from + page - 1)
      if (error) throw new Error(error.message)
      const rows = (data ?? []) as Row[]
      for (const r of rows) all.push({ ...(r.data as object), id: r.id, updatedAt: (r.data.updatedAt as string) ?? r.updated_at })
      if (rows.length < page) break
    }
    return all
  }

  async upsert(c: Collection, records: BaseRecord[]) {
    if (records.length === 0) return
    const rows = records.map(({ id, ...data }) => ({ id, data }))
    const { error } = await this.sb.from(c).upsert(rows)
    if (error) throw new Error(error.message)
  }

  async remove(c: Collection, id: string) {
    const { error } = await this.sb.from(c).delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  async nextNumber(series: string) {
    const { data, error } = await this.sb.rpc('next_number', { p_series: series })
    if (error) throw new Error(error.message)
    return Number(data)
  }
}
