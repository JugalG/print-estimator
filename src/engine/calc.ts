import { evaluate } from './expr'
import type {
  JobSpec,
  Pricing,
  PricingMode,
  QuantityResult,
  Step,
  StepResult,
  TargetKind,
} from './types'

const EPS = 1e-9

export const round2 = (x: number) => Math.round((x + Number.EPSILON) * 100) / 100

/** Round x up to the next multiple of step (no change when step is 0). */
export function ceilTo(x: number, step: number): number {
  if (!step || step <= 0) return x
  return round2(Math.ceil(x / step - EPS) * step)
}

/** Variable names every formula can use, with a short explanation. */
export const JOB_VARIABLES: { name: string; help: string }[] = [
  { name: 'qty', help: 'Finished pieces ordered' },
  { name: 'ups', help: 'Pieces per printed sheet' },
  { name: 'forms', help: 'Sheet runs per piece set (booklet forms)' },
  { name: 'colours', help: 'Colours front + back' },
  { name: 'plates', help: 'Plates needed: colours × forms' },
  { name: 'sides', help: 'Printed sides: 1 or 2' },
  { name: 'net_sheets', help: 'Sheets without waste: qty ÷ ups × forms' },
  { name: 'waste_sheets', help: 'Makeready sheets + running spoilage' },
  { name: 'sheets', help: 'Sheets to buy: net + waste' },
  { name: 'impressions', help: 'Net sheets × sides (how printers usually bill)' },
  { name: 'colour_impressions', help: 'Net sheets × colours (single-colour presses)' },
  { name: 'kg', help: 'Paper weight of all sheets, from sheet size and GSM' },
  { name: 'reams', help: 'Sheets ÷ 500' },
]

/** Derived job numbers for one quantity, used by step formulas. */
export function jobVars(spec: JobSpec, qty: number): Record<string, number> {
  const ups = Math.max(1, spec.ups || 1)
  const forms = Math.max(1, spec.forms || 1)
  const front = Math.max(0, spec.coloursFront || 0)
  const back = Math.max(0, spec.coloursBack || 0)
  const colours = front + back
  const sides = (front > 0 ? 1 : 0) + (back > 0 ? 1 : 0)
  const plates = colours * forms
  const netSheets = Math.ceil(qty / ups - EPS) * forms
  const wasteSheets =
    Math.max(0, spec.makereadyPerPlate || 0) * plates +
    Math.ceil((netSheets * Math.max(0, spec.spoilagePct || 0)) / 100 - EPS)
  const sheets = netSheets + wasteSheets
  const toM = spec.sheetUnit === 'cm' ? 0.01 : 0.0254
  const areaM2 = (spec.sheetW || 0) * toM * ((spec.sheetH || 0) * toM)
  const kg = (sheets * areaM2 * (spec.gsm || 0)) / 1000
  return {
    qty,
    ups,
    forms,
    colours,
    plates,
    sides,
    net_sheets: netSheets,
    waste_sheets: wasteSheets,
    sheets,
    impressions: netSheets * sides,
    colour_impressions: netSheets * colours,
    kg: Math.round(kg * 1000) / 1000,
    reams: sheets / 500,
  }
}

/** Price for a cost at a markup or margin percentage. */
export function applyPct(cost: number, pct: number, mode: PricingMode): number {
  if (mode === 'markup') return cost * (1 + pct / 100)
  const m = Math.min(pct, 99.99) / 100
  return cost / (1 - m)
}

function costStep(step: Step, vars: Record<string, number>): Omit<StepResult, 'pct' | 'price'> {
  let units = 0
  let error: string | undefined
  if (step.basis !== 'lump') {
    try {
      units = evaluate(step.driver || '0', vars)
    } catch (e) {
      error = e instanceof Error ? e.message : String(e)
      units = 0
    }
    units = units * (1 + (step.extraWastePct || 0) / 100)
    if (step.roundUnitsTo > 0) units = Math.ceil(units / step.roundUnitsTo - EPS) * step.roundUnitsTo
    units = Math.max(0, units)
  }
  const per = step.basis === 'thousand' ? units / 1000 : units
  const variable = step.basis === 'lump' ? 0 : (step.rate || 0) * per
  const fixed = step.fixed || 0
  const raw = fixed + variable
  const minimum = step.minimum || 0
  const minimumApplied = minimum > raw + EPS
  const cost = minimumApplied ? minimum : raw
  return {
    stepId: step.id,
    name: step.name,
    units: Math.round(units * 1000) / 1000,
    fixedPart: minimumApplied ? cost : fixed,
    variablePart: minimumApplied ? 0 : variable,
    cost,
    minimumApplied,
    error,
  }
}

export interface CalcInput {
  spec: JobSpec
  steps: Step[]
  pricing: Pricing
  /** Named cost factors usable in formulas. */
  factors?: Record<string, number>
}

/** Cost and price one quantity. */
export function calcQuantity(input: CalcInput, qty: number): QuantityResult {
  const { spec, steps, pricing } = input
  const vars = { ...(input.factors ?? {}), ...jobVars(spec, qty) }
  const errors: string[] = []
  const bufferFactor = 1 + (pricing.bufferPct || 0) / 100

  const results: StepResult[] = steps
    .filter((s) => s.enabled)
    .map((s) => {
      const r = costStep(s, vars)
      if (r.error) errors.push(`${s.name}: ${r.error}`)
      const pct = s.pctOverride ?? pricing.pct
      const price = applyPct(r.cost * bufferFactor, pct, pricing.mode)
      return { ...r, pct, price }
    })

  const cost = results.reduce((a, r) => a + r.cost, 0)
  const fixedCost = results.reduce((a, r) => a + r.fixedPart, 0)
  const variableCost = results.reduce((a, r) => a + r.variablePart, 0)
  const priceRaw = results.reduce((a, r) => a + r.price, 0)

  let price: number
  if (qty <= 0) price = round2(priceRaw)
  else if (pricing.quoteBasis === 'piece') price = round2(ceilTo(priceRaw / qty, pricing.roundPiece) * qty)
  else if (pricing.quoteBasis === 'thousand')
    price = round2((ceilTo((priceRaw / qty) * 1000, pricing.roundThousand) * qty) / 1000)
  else price = ceilTo(priceRaw, pricing.roundLump)
  if (pricing.quoteBasis === 'lump' && !pricing.roundLump) price = round2(priceRaw)

  const profit = price - cost
  const gst = round2((price * (pricing.gstPct || 0)) / 100)
  return {
    qty,
    vars,
    steps: results,
    cost: round2(cost),
    fixedCost: round2(fixedCost),
    variableCost: round2(variableCost),
    buffer: round2(cost * (bufferFactor - 1)),
    priceRaw: round2(priceRaw),
    price,
    perPiece: qty > 0 ? price / qty : 0,
    perThousand: qty > 0 ? (price / qty) * 1000 : 0,
    profit: round2(profit),
    marginPct: price > 0 ? (profit / price) * 100 : 0,
    markupPct: cost > 0 ? (profit / cost) * 100 : 0,
    gst,
    grandTotal: round2(price + gst),
    errors,
  }
}

/** Cost and price every quantity in the job spec. */
export function calcAll(input: CalcInput): QuantityResult[] {
  return input.spec.quantities.filter((q) => q > 0).map((q) => calcQuantity(input, q))
}

export interface TargetResult {
  ok: boolean
  message?: string
  /** Job-level % to set (in the pricing mode) to reach the target before rounding. */
  pct?: number
  markupPct?: number
  marginPct?: number
}

/**
 * Work back from a desired price or profit to the job-level markup or margin.
 * Steps with their own % keep it; only the job-level % changes.
 */
export function solveTarget(input: CalcInput, qty: number, kind: TargetKind, value: number): TargetResult {
  const r = calcQuantity(input, qty)
  if (qty <= 0) return { ok: false, message: 'Pick a quantity first' }
  const bufferFactor = 1 + (input.pricing.bufferPct || 0) / 100
  const enabled = input.steps.filter((s) => s.enabled)
  let fixedPrice = 0
  let flexibleCost = 0
  enabled.forEach((s, i) => {
    const sr = r.steps[i] as StepResult
    if (s.pctOverride !== null && s.pctOverride !== undefined) fixedPrice += sr.price
    else flexibleCost += sr.cost * bufferFactor
  })
  const targetPrice =
    kind === 'total' ? value : kind === 'piece' ? value * qty : kind === 'thousand' ? (value * qty) / 1000 : r.cost + value
  if (flexibleCost <= 0) return { ok: false, message: 'Every step has its own %, so the job % cannot reach the target' }
  const factor = (targetPrice - fixedPrice) / flexibleCost
  if (factor <= 0) return { ok: false, message: 'Target is below the cost of steps with their own %' }
  const markupPct = (factor - 1) * 100
  const marginPct = (1 - 1 / factor) * 100
  if (input.pricing.mode === 'margin' && marginPct >= 100) return { ok: false, message: 'Target needs a margin of 100% or more' }
  return {
    ok: true,
    pct: input.pricing.mode === 'markup' ? markupPct : marginPct,
    markupPct,
    marginPct,
    message: targetPrice < r.cost ? 'This target is below cost: the job would make a loss' : undefined,
  }
}
