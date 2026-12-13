// Sample data for a first start. Every priced record is marked sample: true
// and shows a "Sample" badge until it is edited.

import { calcAll } from '../engine/calc'
import { defaultPricing, labourToStep, materialToStep, newEstimate, rateToStep, transportToStep } from './steps'
import type {
  CollectionMap,
  CostFactor,
  Estimate,
  Facility,
  Labour,
  Material,
  MessageTemplate,
  Rate,
  Settings,
  TransportPreset,
} from './types'

export const DEFAULT_SETTINGS: Omit<Settings, 'id'> = {
  company: 'Your company name',
  address: '',
  phone: '',
  email: '',
  gstin: '',
  defaultMode: 'markup',
  defaultPct: 20,
  bufferPct: 0,
  gstPct: 18,
  quoteBasis: 'piece',
  roundPiece: 0.05,
  roundThousand: 10,
  roundLump: 10,
  staleDays: 60,
  quotePrefix: 'Q-',
  validDays: 7,
  deliveryDays: '5 to 7 working days after artwork approval',
  paymentTerms: '50% advance, balance on delivery',
  quoteFooter: 'A proof will be shared for approval before printing.',
  makereadyPerPlate: 25,
  spoilagePct: 3,
}

export const WHATSAPP_DEFAULT = `Hello {client},

Rate for *{job}*
{spec}

{quantity_lines}

GST {gst_pct} extra.
Delivery: {delivery_days}
Payment: {payment_terms}
Valid till {valid_till}.

{company}
{phone}`

export const WHATSAPP_SHORT = `Hello {client}, {job}: {qty} pcs at {rate}. Total {total} + GST {gst_pct} = {grand_total}. Delivery {delivery_days}. {company}`

export const EMAIL_DEFAULT = `Dear {client},

Thank you for your enquiry. Please find our quotation for {job} below.

Specification: {spec}

{quantity_lines}

GST: {gst_pct} extra.
Delivery: {delivery_days}
Payment terms: {payment_terms}
This quotation is valid until {valid_till}.

Please confirm the quantity to go ahead. We will share a proof for approval before printing.

Regards,
{company}
{phone} | {email}
GSTIN: {gstin}`

export type SeedData = { [K in keyof CollectionMap]: CollectionMap[K][] }

/**
 * Fixed ids for sample records: if two devices seed at the same moment, they
 * write the same rows instead of creating duplicates.
 */
function seedIds() {
  let i = 0
  return () => {
    i += 1
    return `00000000-0000-4000-8000-${i.toString(16).padStart(12, '0')}`
  }
}

export function buildSeed(): SeedData {
  const newId = seedIds()
  const now = new Date().toISOString()
  const stamp = { updatedAt: now, sample: true }

  const settings: Settings = { id: newId(), ...DEFAULT_SETTINGS, updatedAt: now }

  const fac = (name: string, estate: string, unit: string, processes: string): Facility => ({
    id: newId(),
    name,
    estate,
    unit,
    contact: '',
    phone: '',
    gstin: '',
    processes,
    notes: '',
    ...stamp,
  })
  const press = fac('Sample Offset Press', 'Estate A', 'B-61', 'Offset printing')
  const ctp = fac('Sample CTP Plates', 'Estate A', 'B-40', 'Plates')
  const lam = fac('Sample Lamination Works', 'Estate A', 'C-12', 'Lamination, UV')
  const fin = fac('Sample Cutting & Binding', 'Estate B', 'Unit 7', 'Cutting, folding, binding')
  const facilities = [press, ctp, lam, fin]

  const rate = (facilityId: string, r: Partial<Rate>): Rate => ({
    id: newId(),
    facilityId,
    process: '',
    kind: 'process',
    basis: 'unit',
    unitLabel: 'piece',
    driver: 'qty',
    rate: 0,
    fixed: 0,
    minimum: 0,
    roundUnitsTo: 0,
    wastePct: 0,
    notes: '',
    ...stamp,
    ...r,
  })
  const rates: Rate[] = [
    rate(ctp.id, { process: 'CTP plate', unitLabel: 'plate', driver: 'plates', rate: 350 }),
    rate(press.id, {
      process: 'Offset printing, 4-colour machine',
      basis: 'thousand',
      unitLabel: 'impression',
      driver: 'impressions',
      rate: 900,
      minimum: 2500,
      roundUnitsTo: 1000,
      notes: 'Billed per started 1,000 impressions',
    }),
    rate(press.id, {
      process: 'Offset printing, single colour',
      basis: 'thousand',
      unitLabel: 'impression',
      driver: 'colour_impressions',
      rate: 250,
      minimum: 800,
      roundUnitsTo: 1000,
    }),
    rate(lam.id, { process: 'Thermal gloss lamination, one side', unitLabel: 'sheet', driver: 'net_sheets', rate: 1.5, minimum: 500 }),
    rate(lam.id, { process: 'Spot UV', unitLabel: 'sheet', driver: 'net_sheets', rate: 2, minimum: 800 }),
    rate(fin.id, { process: 'Cutting', basis: 'thousand', unitLabel: 'sheet', driver: 'net_sheets', rate: 80, minimum: 250 }),
    rate(fin.id, { process: 'Folding', basis: 'thousand', unitLabel: 'piece', driver: 'qty', rate: 150, minimum: 300 }),
    rate(fin.id, { process: 'Packing', basis: 'thousand', unitLabel: 'piece', driver: 'qty', rate: 100, minimum: 200 }),
  ]

  const material = (m: Partial<Material>): Material => ({
    id: newId(),
    name: '',
    kind: 'paper',
    sheetW: 23,
    sheetH: 36,
    sheetUnit: 'in',
    gsm: 0,
    priceBasis: 'kg',
    rate: 0,
    supplier: 'Sample Paper Mill',
    notes: '',
    ...stamp,
    ...m,
  })
  const materials: Material[] = [
    material({ name: 'Art paper 130 GSM, 23×36 in', gsm: 130, rate: 95 }),
    material({ name: 'Art paper 170 GSM, 23×36 in', gsm: 170, rate: 95 }),
    material({ name: 'Maplitho 70 GSM, 23×36 in', gsm: 70, rate: 80 }),
    material({ name: 'Duplex board 300 GSM, 25×36 in', kind: 'board', sheetW: 25, gsm: 300, rate: 70 }),
    material({ name: 'Packing box', kind: 'other', priceBasis: 'piece', rate: 25, supplier: '', gsm: 0, notes: 'Use a formula such as ceil(qty / box_capacity)' }),
  ]

  const labour: Labour[] = [
    { id: newId(), name: 'Helper', kind: 'labour', basis: 'day', rate: 800, minimum: 0, notes: '', ...stamp },
    { id: newId(), name: 'Packing labour', kind: 'labour', basis: 'piece', rate: 0.05, minimum: 300, notes: '', ...stamp },
    { id: newId(), name: 'Hamali', kind: 'hamali', basis: 'load', rate: 300, minimum: 0, notes: 'Loading and moving within the estate', ...stamp },
  ]

  const tp = (name: string, amount: number, notes = ''): TransportPreset => ({ id: newId(), name, amount, notes, ...stamp })
  const transport_presets: TransportPreset[] = [
    tp('Handcart within estate', 200),
    tp('Tempo', 1200),
    tp('Truck', 3500),
    tp('Courier', 250),
    tp('Urgent delivery', 1500),
  ]

  const cost_factors: CostFactor[] = [
    { id: newId(), key: 'box_capacity', label: 'Pieces per packing box', value: 500, unit: 'pcs', notes: '', ...stamp },
  ]

  const tpl = (name: string, channel: MessageTemplate['channel'], body: string, subject = '', isDefault = false): MessageTemplate => ({
    id: newId(),
    name,
    channel,
    subject,
    body,
    isDefault,
    updatedAt: now,
  })
  const message_templates: MessageTemplate[] = [
    tpl('WhatsApp: all quantities', 'whatsapp', WHATSAPP_DEFAULT, '', true),
    tpl('WhatsApp: one line', 'whatsapp', WHATSAPP_SHORT),
    tpl('Email: formal quotation', 'email', EMAIL_DEFAULT, 'Quotation {quote_no}: {job}', true),
  ]

  // A worked sample so the estimate screen is not empty on day one.
  const paper = materials[0] as Material
  const box = materials[4] as Material
  const sample: Estimate = {
    ...newEstimate(settings),
    id: newId(),
    number: 'SAMPLE',
    title: 'A4 pamphlet (sample)',
    client: 'Sample client',
    description: 'A4, 4+4 colour, 130 GSM art paper',
    spec: {
      quantities: [2000, 5000, 10000],
      ups: 6,
      forms: 1,
      coloursFront: 4,
      coloursBack: 4,
      sheetW: 23,
      sheetH: 36,
      sheetUnit: 'in',
      gsm: 130,
      makereadyPerPlate: settings.makereadyPerPlate,
      spoilagePct: settings.spoilagePct,
    },
    pricing: defaultPricing(settings),
    steps: [
      materialToStep(paper),
      rateToStep(rates[0] as Rate, facilities),
      rateToStep(rates[1] as Rate, facilities),
      rateToStep(rates[5] as Rate, facilities),
      { ...materialToStep(box), name: 'Packing boxes', driver: 'ceil(qty / box_capacity)', unitLabel: 'box' },
      labourToStep(labour[2] as Labour),
      transportToStep(transport_presets[1] as TransportPreset),
    ],
    sample: true,
    updatedAt: now,
  }
  sample.focusQty = 5000
  // Make sure the sample computes cleanly.
  calcAll({ spec: sample.spec, steps: sample.steps, pricing: sample.pricing, factors: { box_capacity: 500 } })

  return {
    facilities,
    rates,
    materials,
    labour,
    transport_presets,
    cost_factors,
    message_templates,
    estimates: [sample],
    clients: [],
    settings: [settings],
  }
}
