import { describe, expect, it } from 'vitest'
import { buildSeed } from '../src/data/seed'
import { calcAll } from '../src/engine/calc'

describe('sample data', () => {
  it('uses the same ids every time, so seeding twice cannot duplicate rows', () => {
    const a = buildSeed()
    const b = buildSeed()
    expect(a.rates.map((r) => r.id)).toEqual(b.rates.map((r) => r.id))
    expect(a.settings[0]?.id).toBe(b.settings[0]?.id)
    const all = Object.values(a).flat().map((r) => r.id)
    expect(new Set(all).size).toBe(all.length)
    for (const id of all) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('links every sample rate to a sample facility', () => {
    const s = buildSeed()
    const ids = new Set(s.facilities.map((f) => f.id))
    for (const r of s.rates) expect(ids.has(r.facilityId)).toBe(true)
  })

  it('prices the sample estimate without formula errors', () => {
    const s = buildSeed()
    const e = s.estimates[0]!
    const factors = Object.fromEntries(s.cost_factors.map((f) => [f.key, f.value]))
    const results = calcAll({ spec: e.spec, steps: e.steps, pricing: e.pricing, factors })
    expect(results).toHaveLength(3)
    for (const r of results) {
      expect(r.errors).toEqual([])
      expect(r.price).toBeGreaterThan(r.cost)
    }
    // Price per piece falls as quantity rises.
    expect(results[0]!.perPiece).toBeGreaterThan(results[2]!.perPiece)
  })
})
