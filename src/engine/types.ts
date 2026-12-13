// Types shared by the costing engine and the screens.

/** How a line is charged: a lump sum, per unit, or per 1,000 units. */
export type Basis = 'lump' | 'unit' | 'thousand'

export type StepKind = 'material' | 'process' | 'labour' | 'hamali' | 'transport' | 'other'

export interface JobSpec {
  /** Quantities to price side by side, in finished pieces. */
  quantities: number[]
  /** Finished pieces per printed sheet. */
  ups: number
  /** Separate sheet runs per piece set, e.g. forms of a booklet. Usually 1. */
  forms: number
  coloursFront: number
  coloursBack: number
  sheetW: number
  sheetH: number
  sheetUnit: 'in' | 'cm'
  gsm: number
  /** Makeready waste sheets per plate. */
  makereadyPerPlate: number
  /** Running spoilage, % of net sheets. */
  spoilagePct: number
}

export interface StepSource {
  collection: 'rates' | 'materials' | 'labour' | 'transport_presets'
  id: string
  /** Values copied from the rate book when the step was added. */
  rate: number
  fixed: number
  minimum: number
}

export interface Step {
  id: string
  name: string
  kind: StepKind
  vendorId?: string
  vendorName?: string
  basis: Basis
  /** What one unit is called: impression, sheet, kg, plate, piece, day, load, trip. */
  unitLabel: string
  /** Formula for the number of units, e.g. "impressions". Ignored for lump sums. */
  driver: string
  rate: number
  fixed: number
  minimum: number
  /** Round units up to a multiple, e.g. 1000. 0 means no rounding. */
  roundUnitsTo: number
  /** Extra waste on this step's units, %. */
  extraWastePct: number
  /** Markup or margin % for this step only; null uses the job's value. */
  pctOverride: number | null
  enabled: boolean
  note?: string
  source?: StepSource
}

export type PricingMode = 'markup' | 'margin'
export type QuoteBasis = 'piece' | 'thousand' | 'lump'

export interface Pricing {
  mode: PricingMode
  /** Markup % on cost, or margin % on price, depending on mode. */
  pct: number
  /** Hidden cushion added to cost before markup, %. */
  bufferPct: number
  gstPct: number
  quoteBasis: QuoteBasis
  /** Round up to these steps. 0 = no rounding. */
  roundPiece: number
  roundThousand: number
  roundLump: number
}

export interface StepResult {
  stepId: string
  name: string
  units: number
  fixedPart: number
  variablePart: number
  cost: number
  minimumApplied: boolean
  pct: number
  price: number
  error?: string
}

export interface QuantityResult {
  qty: number
  vars: Record<string, number>
  steps: StepResult[]
  /** True cost of all steps. */
  cost: number
  /** Cost that does not change with quantity (setup, minimums, lump sums). */
  fixedCost: number
  variableCost: number
  buffer: number
  /** Price before rounding. */
  priceRaw: number
  /** Price after rounding to the quote basis, before GST. */
  price: number
  perPiece: number
  perThousand: number
  profit: number
  marginPct: number
  markupPct: number
  gst: number
  grandTotal: number
  errors: string[]
}

export type TargetKind = 'total' | 'piece' | 'thousand' | 'profit'
