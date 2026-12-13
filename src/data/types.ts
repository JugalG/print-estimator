import type { Basis, JobSpec, Pricing, PricingMode, QuoteBasis, Step, StepKind } from '../engine/types'

export interface BaseRecord {
  id: string
  updatedAt?: string
  /** Sample data shipped with the app, to be replaced with real values. */
  sample?: boolean
}

export interface Facility extends BaseRecord {
  name: string
  estate: string
  unit: string
  contact: string
  phone: string
  gstin: string
  processes: string
  notes: string
}

export interface Rate extends BaseRecord {
  facilityId: string
  process: string
  kind: StepKind
  basis: Basis
  unitLabel: string
  driver: string
  rate: number
  fixed: number
  minimum: number
  roundUnitsTo: number
  wastePct: number
  notes: string
}

export type MaterialPriceBasis = 'kg' | 'sheet' | 'ream' | 'piece'

export interface Material extends BaseRecord {
  name: string
  kind: 'paper' | 'board' | 'plate' | 'film' | 'other'
  sheetW: number
  sheetH: number
  sheetUnit: 'in' | 'cm'
  gsm: number
  priceBasis: MaterialPriceBasis
  rate: number
  supplier: string
  notes: string
}

export interface Labour extends BaseRecord {
  name: string
  kind: 'labour' | 'hamali'
  basis: 'day' | 'hour' | 'piece' | 'load'
  rate: number
  minimum: number
  notes: string
}

export interface TransportPreset extends BaseRecord {
  name: string
  amount: number
  notes: string
}

export interface CostFactor extends BaseRecord {
  /** Name used in formulas, e.g. box_capacity. */
  key: string
  label: string
  value: number
  unit: string
  notes: string
}

export interface MessageTemplate extends BaseRecord {
  name: string
  channel: 'whatsapp' | 'email'
  subject: string
  body: string
  isDefault: boolean
}

export interface Estimate extends BaseRecord {
  number: string
  title: string
  client: string
  /** Specification line shown to the client. Empty: built from the job spec. */
  description: string
  createdAt: string
  spec: JobSpec
  steps: Step[]
  pricing: Pricing
  notes: string
  validDays: number
  deliveryDays: string
  paymentTerms: string
  /** Quantity shown in the profit panel. */
  focusQty?: number
}

export interface Client extends BaseRecord {
  name: string
  phone: string
  email: string
  gstin: string
  notes: string
}

export interface Settings extends BaseRecord {
  company: string
  address: string
  phone: string
  email: string
  gstin: string
  defaultMode: PricingMode
  defaultPct: number
  bufferPct: number
  gstPct: number
  quoteBasis: QuoteBasis
  roundPiece: number
  roundThousand: number
  roundLump: number
  staleDays: number
  quotePrefix: string
  validDays: number
  deliveryDays: string
  paymentTerms: string
  /** Printed at the foot of every PDF quote. */
  quoteFooter: string
  makereadyPerPlate: number
  spoilagePct: number
}

export interface CollectionMap {
  facilities: Facility
  rates: Rate
  materials: Material
  labour: Labour
  transport_presets: TransportPreset
  cost_factors: CostFactor
  message_templates: MessageTemplate
  estimates: Estimate
  clients: Client
  settings: Settings
}

export type Collection = keyof CollectionMap

export const COLLECTIONS: Collection[] = [
  'facilities',
  'rates',
  'materials',
  'labour',
  'transport_presets',
  'cost_factors',
  'message_templates',
  'estimates',
  'clients',
  'settings',
]

/** Collections whose prices go stale. */
export const PRICED: Collection[] = ['rates', 'materials', 'labour', 'transport_presets', 'cost_factors']
