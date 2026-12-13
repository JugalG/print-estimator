// Turn rate-book entries into estimate steps, and make new estimates.
// A step copies the rate's values, so later rate changes never alter a saved quote.

import type { JobSpec, Pricing, Step } from '../engine/types'
import { newId } from '../lib/store'
import type { Estimate, Facility, Labour, Material, Rate, Settings, TransportPreset } from './types'

export function blankStep(): Step {
  return {
    id: newId(),
    name: 'New step',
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
  }
}

export function rateToStep(r: Rate, facilities: Facility[]): Step {
  const f = facilities.find((x) => x.id === r.facilityId)
  return {
    ...blankStep(),
    name: r.process,
    kind: r.kind,
    vendorId: f?.id,
    vendorName: f ? `${f.name}${f.unit ? `, ${f.unit}` : ''}` : undefined,
    basis: r.basis,
    unitLabel: r.unitLabel,
    driver: r.driver,
    rate: r.rate,
    fixed: r.fixed,
    minimum: r.minimum,
    roundUnitsTo: r.roundUnitsTo,
    extraWastePct: r.wastePct,
    source: { collection: 'rates', id: r.id, rate: r.rate, fixed: r.fixed, minimum: r.minimum },
  }
}

const MATERIAL_DRIVER: Record<Material['priceBasis'], { driver: string; unitLabel: string }> = {
  kg: { driver: 'kg', unitLabel: 'kg' },
  sheet: { driver: 'sheets', unitLabel: 'sheet' },
  ream: { driver: 'reams', unitLabel: 'ream' },
  piece: { driver: 'qty', unitLabel: 'piece' },
}

export function materialToStep(m: Material): Step {
  const d = MATERIAL_DRIVER[m.priceBasis]
  return {
    ...blankStep(),
    name: m.name,
    kind: 'material',
    vendorName: m.supplier || undefined,
    basis: 'unit',
    unitLabel: d.unitLabel,
    driver: d.driver,
    rate: m.rate,
    source: { collection: 'materials', id: m.id, rate: m.rate, fixed: 0, minimum: 0 },
  }
}

const LABOUR_DRIVER: Record<Labour['basis'], string> = { day: '1', hour: '1', piece: 'qty', load: '1' }

export function labourToStep(l: Labour): Step {
  return {
    ...blankStep(),
    name: l.name,
    kind: l.kind,
    basis: 'unit',
    unitLabel: l.basis,
    driver: LABOUR_DRIVER[l.basis],
    rate: l.rate,
    minimum: l.minimum,
    source: { collection: 'labour', id: l.id, rate: l.rate, fixed: 0, minimum: l.minimum },
  }
}

export function transportToStep(t: TransportPreset): Step {
  return {
    ...blankStep(),
    name: `Transport: ${t.name}`,
    kind: 'transport',
    basis: 'lump',
    unitLabel: 'trip',
    driver: '',
    fixed: t.amount,
    source: { collection: 'transport_presets', id: t.id, rate: 0, fixed: t.amount, minimum: 0 },
  }
}

export function defaultSpec(s: Settings): JobSpec {
  return {
    quantities: [1000, 2000, 5000],
    ups: 1,
    forms: 1,
    coloursFront: 4,
    coloursBack: 0,
    sheetW: 23,
    sheetH: 36,
    sheetUnit: 'in',
    gsm: 130,
    makereadyPerPlate: s.makereadyPerPlate,
    spoilagePct: s.spoilagePct,
  }
}

export function defaultPricing(s: Settings): Pricing {
  return {
    mode: s.defaultMode,
    pct: s.defaultPct,
    bufferPct: s.bufferPct,
    gstPct: s.gstPct,
    quoteBasis: s.quoteBasis,
    roundPiece: s.roundPiece,
    roundThousand: s.roundThousand,
    roundLump: s.roundLump,
  }
}

export function newEstimate(s: Settings): Estimate {
  return {
    id: newId(),
    number: '',
    title: '',
    client: '',
    description: '',
    createdAt: new Date().toISOString(),
    spec: defaultSpec(s),
    steps: [],
    pricing: defaultPricing(s),
    notes: '',
    validDays: s.validDays,
    deliveryDays: s.deliveryDays,
    paymentTerms: s.paymentTerms,
  }
}

/** The specification line shown to the client. */
export function autoSpecLine(e: Estimate): string {
  const s = e.spec
  const parts: string[] = []
  if (s.coloursFront || s.coloursBack) parts.push(`${s.coloursFront}+${s.coloursBack} colour`)
  if (s.gsm) parts.push(`${s.gsm} GSM`)
  return parts.join(', ')
}

export function specLine(e: Estimate): string {
  return e.description?.trim() || autoSpecLine(e)
}

/** True when the step's values differ from the rate book values it was copied from. */
export function isOverridden(step: Step): boolean {
  const src = step.source
  if (!src) return false
  return step.rate !== src.rate || step.fixed !== src.fixed || step.minimum !== src.minimum
}
