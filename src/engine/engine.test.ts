import { describe, expect, it } from 'vitest'
import { checkExpr, evaluate, ExprError } from './expr'
import { applyPct, calcAll, calcQuantity, ceilTo, jobVars, solveTarget } from './calc'
import { fillTemplate } from './template'
import type { JobSpec, Pricing, Step } from './types'

const spec: JobSpec = {
  quantities: [1000, 5000],
  ups: 4,
  forms: 1,
  coloursFront: 4,
  coloursBack: 4,
  sheetW: 23,
  sheetH: 36,
  sheetUnit: 'in',
  gsm: 130,
  makereadyPerPlate: 0,
  spoilagePct: 0,
}

const pricing: Pricing = {
  mode: 'markup',
  pct: 20,
  bufferPct: 0,
  gstPct: 18,
  quoteBasis: 'lump',
  roundPiece: 0,
  roundThousand: 0,
  roundLump: 0,
}

let nextId = 0
function step(p: Partial<Step>): Step {
  return {
    id: `s${nextId++}`,
    name: 'step',
    kind: 'process',
    basis: 'unit',
    unitLabel: 'piece',
    driver: 'qty',
    rate: 0,
    fixed: 0,
    minimum: 0,
    roundUnitsTo: 0,
    extraWastePct: 0,
    pctOverride: null,
    enabled: true,
    ...p,
  }
}

// The worked example from the spec: ₹6,000 fixed, ₹1.35 per piece.
const docSteps: Step[] = [
  step({ name: 'Plates', basis: 'lump', fixed: 2800 }),
  step({ name: 'Printing', fixed: 1200, rate: 0.3 }),
  step({ name: 'Paper', fixed: 200, rate: 0.6 }),
  step({ name: 'Lamination', fixed: 300, rate: 0.4 }),
  step({ name: 'Cutting and packing', kind: 'labour', fixed: 500, rate: 0.05 }),
  step({ name: 'Transport', kind: 'transport', basis: 'lump', fixed: 1000 }),
]

describe('formula evaluator', () => {
  it('handles arithmetic, precedence and functions', () => {
    expect(evaluate('1 + 2 * 3', {})).toBe(7)
    expect(evaluate('(1 + 2) * 3', {})).toBe(9)
    expect(evaluate('2 ^ 3 ^ 2', {})).toBe(512)
    expect(evaluate('-qty + 10', { qty: 4 })).toBe(6)
    expect(evaluate('ceil(qty / 500)', { qty: 1001 })).toBe(3)
    expect(evaluate('ceilTo(1240, 1000)', {})).toBe(2000)
    expect(evaluate('max(1, 5, 3)', {})).toBe(5)
    expect(evaluate('if(qty > 1000, 2, 1)', { qty: 1500 })).toBe(2)
  })

  it('does not round 2.0000000001 up to 3', () => {
    expect(evaluate('ceil(0.6 / 0.3)', {})).toBe(2)
  })

  it('reports unknown names and bad syntax', () => {
    expect(() => evaluate('foo + 1', {})).toThrow(ExprError)
    expect(() => evaluate('1 +', {})).toThrow(ExprError)
    expect(() => evaluate('constructor', {})).toThrow(ExprError)
    expect(checkExpr('qty * paper_rate', ['qty'])).toMatch(/paper_rate/)
    expect(checkExpr('qty * 2', ['qty'])).toBeNull()
    expect(checkExpr('ceil(', ['qty'])).not.toBeNull()
  })
})

describe('job variables', () => {
  it('derives sheets, plates, impressions and paper weight', () => {
    const v = jobVars({ ...spec, makereadyPerPlate: 25, spoilagePct: 3 }, 1000)
    expect(v.net_sheets).toBe(250)
    expect(v.plates).toBe(8)
    expect(v.waste_sheets).toBe(25 * 8 + 8) // 200 makeready + ceil(7.5)
    expect(v.sheets).toBe(458)
    expect(v.impressions).toBe(500)
    expect(v.colour_impressions).toBe(2000)
    // 23 x 36 in = 0.534193 m2; x 130 gsm x 458 sheets = 31.8 kg
    expect(v.kg).toBeCloseTo(31.806, 2)
  })
})

describe('costing', () => {
  const input = { spec, steps: docSteps, pricing }

  it('matches the spec example: price per piece falls with quantity', () => {
    const [q1, q5] = calcAll(input)
    expect(q1?.cost).toBe(7350)
    expect(q1?.price).toBe(8820)
    expect(q1?.perPiece).toBeCloseTo(8.82, 5)
    expect(q5?.cost).toBe(12750)
    expect(q5?.price).toBe(15300)
    expect(q5?.perPiece).toBeCloseTo(3.06, 5)
    expect(q1?.fixedCost).toBe(6000)
    expect(q1?.variableCost).toBe(1350)
  })

  it('applies GST on the price', () => {
    const r = calcQuantity(input, 1000)
    expect(r.gst).toBe(1587.6)
    expect(r.grandTotal).toBe(10407.6)
  })

  it('reports profit, margin and markup', () => {
    const r = calcQuantity(input, 1000)
    expect(r.profit).toBe(1470)
    expect(r.markupPct).toBeCloseTo(20, 6)
    expect(r.marginPct).toBeCloseTo(16.667, 2)
  })

  it('treats margin differently from markup', () => {
    expect(applyPct(100, 25, 'markup')).toBe(125)
    expect(applyPct(100, 20, 'margin')).toBe(125)
    const r = calcQuantity({ ...input, pricing: { ...pricing, mode: 'margin', pct: 20 } }, 1000)
    expect(r.price).toBeCloseTo(9187.5, 2)
    expect(r.marginPct).toBeCloseTo(20, 6)
  })

  it('applies a minimum charge when the run is small', () => {
    const s = step({ name: 'Printing', basis: 'thousand', driver: 'impressions', rate: 900, minimum: 2500 })
    const r = calcQuantity({ spec, steps: [s], pricing }, 1000)
    // 500 impressions x 900 / 1000 = 450, below the 2,500 minimum
    expect(r.steps[0]?.minimumApplied).toBe(true)
    expect(r.cost).toBe(2500)
    expect(r.fixedCost).toBe(2500)
  })

  it('rounds units up when asked, e.g. billing per started 1,000', () => {
    const s = step({ basis: 'thousand', driver: 'impressions', rate: 900, roundUnitsTo: 1000 })
    const r = calcQuantity({ spec, steps: [s], pricing }, 1000)
    expect(r.steps[0]?.units).toBe(1000)
    expect(r.cost).toBe(900)
  })

  it('adds extra waste to a step', () => {
    const s = step({ rate: 1, extraWastePct: 10 })
    expect(calcQuantity({ spec, steps: [s], pricing }, 1000).cost).toBe(1100)
  })

  it('uses cost factors in formulas', () => {
    const s = step({ name: 'Boxes', driver: 'ceil(qty / box_capacity)', rate: 25 })
    const r = calcQuantity({ spec, steps: [s], pricing, factors: { box_capacity: 500 } }, 1200)
    expect(r.steps[0]?.units).toBe(3)
    expect(r.cost).toBe(75)
  })

  it('keeps going when a formula is wrong, and says which step', () => {
    const s = step({ name: 'Bad', driver: 'nonsense * 2', rate: 1 })
    const r = calcQuantity({ spec, steps: [s, ...docSteps], pricing }, 1000)
    expect(r.errors[0]).toMatch(/Bad/)
    expect(r.cost).toBe(7350)
  })

  it('skips switched-off steps', () => {
    const steps = docSteps.map((s) => (s.name === 'Transport' ? { ...s, enabled: false } : s))
    expect(calcQuantity({ spec, steps, pricing }, 1000).cost).toBe(6350)
  })

  it('uses a per-step % when set', () => {
    const steps = docSteps.map((s) => (s.name === 'Transport' ? { ...s, pctOverride: 0 } : s))
    const r = calcQuantity({ spec, steps, pricing }, 1000)
    expect(r.price).toBe(6350 * 1.2 + 1000)
  })

  it('folds a buffer into the price and counts it as profit', () => {
    const r = calcQuantity({ ...input, pricing: { ...pricing, bufferPct: 5 } }, 1000)
    expect(r.buffer).toBe(367.5)
    expect(r.price).toBeCloseTo(7350 * 1.05 * 1.2, 2)
    expect(r.profit).toBeCloseTo(7350 * 1.05 * 1.2 - 7350, 2)
  })
})

describe('rounding', () => {
  it('rounds up without float errors', () => {
    expect(ceilTo(8.82, 0.05)).toBe(8.85)
    expect(ceilTo(8.85, 0.05)).toBe(8.85)
    expect(ceilTo(1234, 10)).toBe(1240)
    expect(ceilTo(1230, 10)).toBe(1230)
  })

  it('rounds the per-piece rate up for per-piece quotes', () => {
    const r = calcQuantity(
      { spec, steps: docSteps, pricing: { ...pricing, quoteBasis: 'piece', roundPiece: 0.05 } },
      1000,
    )
    expect(r.perPiece).toBeCloseTo(8.85, 6)
    expect(r.price).toBe(8850)
  })

  it('rounds the per-1,000 rate for per-1,000 quotes', () => {
    const r = calcQuantity(
      { spec, steps: docSteps, pricing: { ...pricing, quoteBasis: 'thousand', roundThousand: 50 } },
      5000,
    )
    expect(r.perThousand).toBe(3100)
    expect(r.price).toBe(15500)
  })

  it('rounds lump sums up', () => {
    const r = calcQuantity({ spec, steps: docSteps, pricing: { ...pricing, roundLump: 100 } }, 1000)
    expect(r.price).toBe(8900)
  })
})

describe('target mode', () => {
  const input = { spec, steps: docSteps, pricing }

  it('finds the markup for a target total', () => {
    const t = solveTarget(input, 1000, 'total', 9187.5)
    expect(t.ok).toBe(true)
    expect(t.pct).toBeCloseTo(25, 6)
    expect(t.marginPct).toBeCloseTo(20, 6)
  })

  it('finds the markup for a target per-piece rate and profit', () => {
    expect(solveTarget(input, 5000, 'piece', 3.06).pct).toBeCloseTo(20, 6)
    expect(solveTarget(input, 1000, 'profit', 735).pct).toBeCloseTo(10, 6)
  })

  it('answers in margin terms when the job uses margin', () => {
    const t = solveTarget({ ...input, pricing: { ...pricing, mode: 'margin' } }, 1000, 'total', 9187.5)
    expect(t.pct).toBeCloseTo(20, 6)
  })

  it('warns when the target is below cost', () => {
    const t = solveTarget(input, 1000, 'total', 7000)
    expect(t.ok).toBe(true)
    expect(t.message).toMatch(/loss/)
  })

  it('accounts for steps with their own %', () => {
    const steps = docSteps.map((s) => (s.name === 'Transport' ? { ...s, pctOverride: 0 } : s))
    const t = solveTarget({ ...input, steps }, 1000, 'total', 6350 * 1.3 + 1000)
    expect(t.pct).toBeCloseTo(30, 6)
  })
})

describe('message templates', () => {
  it('fills placeholders and leaves unknown ones', () => {
    expect(fillTemplate('Dear {client}, {total} {unknown}', { client: 'Mehta', total: '₹10' })).toBe(
      'Dear Mehta, ₹10 {unknown}',
    )
  })
})
