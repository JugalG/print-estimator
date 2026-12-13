// Fills WhatsApp and email message templates such as
// "Dear {client}, rate for {job}: {quantity_lines}".

import { dateIN, money, money2, n } from './format'
import type { QuantityResult, QuoteBasis } from './types'

export const PLACEHOLDERS: { key: string; help: string }[] = [
  { key: 'client', help: 'Client name' },
  { key: 'job', help: 'Job title' },
  { key: 'spec', help: 'Job specification line' },
  { key: 'quote_no', help: 'Quote number' },
  { key: 'date', help: "Today's date" },
  { key: 'valid_till', help: 'Quote valid until' },
  { key: 'qty', help: 'First quantity' },
  { key: 'rate', help: 'Rate for the first quantity, in the quote basis' },
  { key: 'rate_per_piece', help: 'Per piece, first quantity' },
  { key: 'rate_per_1000', help: 'Per 1,000, first quantity' },
  { key: 'total', help: 'Total before GST, first quantity' },
  { key: 'gst_pct', help: 'GST %' },
  { key: 'gst', help: 'GST amount, first quantity' },
  { key: 'grand_total', help: 'Total with GST, first quantity' },
  { key: 'quantity_lines', help: 'One line per quantity with rate and total' },
  { key: 'delivery_days', help: 'Delivery time' },
  { key: 'payment_terms', help: 'Payment terms' },
  { key: 'company', help: 'Your company name' },
  { key: 'phone', help: 'Your phone' },
  { key: 'email', help: 'Your email' },
  { key: 'gstin', help: 'Your GSTIN' },
]

export interface MessageContext {
  client: string
  job: string
  spec: string
  quoteNo: string
  date: Date
  validTill: Date
  results: QuantityResult[]
  quoteBasis: QuoteBasis
  gstPct: number
  deliveryDays: string
  paymentTerms: string
  company: string
  phone: string
  email: string
  gstin: string
}

export function rateText(r: QuantityResult, basis: QuoteBasis): string {
  if (basis === 'piece') return `${money2(r.perPiece)} per piece`
  if (basis === 'thousand') return `${money(r.perThousand)} per 1,000`
  return `${money(r.price)} lump sum`
}

export function quantityLine(r: QuantityResult, basis: QuoteBasis): string {
  const rate = basis === 'lump' ? '' : `${rateText(r, basis)} = `
  return `${n(r.qty)} pcs: ${rate}${money(r.price)} + GST`
}

export function buildValues(ctx: MessageContext): Record<string, string> {
  const first = ctx.results[0]
  return {
    client: ctx.client || 'Sir/Madam',
    job: ctx.job,
    spec: ctx.spec,
    quote_no: ctx.quoteNo,
    date: dateIN(ctx.date),
    valid_till: dateIN(ctx.validTill),
    qty: first ? n(first.qty) : '',
    rate: first ? rateText(first, ctx.quoteBasis) : '',
    rate_per_piece: first ? money2(first.perPiece) : '',
    rate_per_1000: first ? money(first.perThousand) : '',
    total: first ? money(first.price) : '',
    gst_pct: `${ctx.gstPct}%`,
    gst: first ? money(first.gst) : '',
    grand_total: first ? money(first.grandTotal) : '',
    quantity_lines: ctx.results.map((r) => '• ' + quantityLine(r, ctx.quoteBasis)).join('\n'),
    delivery_days: ctx.deliveryDays,
    payment_terms: ctx.paymentTerms,
    company: ctx.company,
    phone: ctx.phone,
    email: ctx.email,
    gstin: ctx.gstin,
  }
}

/** Replace {name} placeholders. Unknown names are left as written. */
export function fillTemplate(body: string, values: Record<string, string>): string {
  return body.replace(/\{([a-z_0-9]+)\}/g, (whole, key: string) =>
    Object.prototype.hasOwnProperty.call(values, key) ? (values[key] as string) : whole,
  )
}
