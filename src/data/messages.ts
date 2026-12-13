import { dateIN, money, money2, n, pct, units } from '../engine/format'
import { buildValues, fillTemplate, type MessageContext } from '../engine/template'
import type { QuantityResult } from '../engine/types'
import { specLine } from './steps'
import type { Estimate, MessageTemplate, Settings } from './types'

export function validTill(e: Estimate): Date {
  const d = new Date(e.createdAt || Date.now())
  d.setDate(d.getDate() + (e.validDays || 0))
  return d
}

export function messageContext(e: Estimate, results: QuantityResult[], s: Settings): MessageContext {
  return {
    client: e.client,
    job: e.title || 'your job',
    spec: specLine(e),
    quoteNo: e.number || 'draft',
    date: new Date(),
    validTill: validTill(e),
    results,
    quoteBasis: e.pricing.quoteBasis,
    gstPct: e.pricing.gstPct,
    deliveryDays: e.deliveryDays,
    paymentTerms: e.paymentTerms,
    company: s.company,
    phone: s.phone,
    email: s.email,
    gstin: s.gstin,
  }
}

export function renderMessage(t: MessageTemplate, e: Estimate, results: QuantityResult[], s: Settings) {
  const values = buildValues(messageContext(e, results, s))
  return { subject: fillTemplate(t.subject || '', values), body: fillTemplate(t.body, values) }
}

/** Plain-text internal sheet: cost, price and profit per step. Never send this to a client. */
export function internalSheetText(e: Estimate, r: QuantityResult): string {
  const lines: string[] = []
  lines.push(`INTERNAL: ${e.title || 'Estimate'} ${e.number ? `(${e.number})` : ''}`.trim())
  lines.push(`Client: ${e.client || '-'} | Qty: ${n(r.qty)} | ${dateIN(new Date())}`)
  lines.push('')
  const steps = e.steps.filter((s) => s.enabled)
  r.steps.forEach((sr, i) => {
    const s = steps[i]
    if (!s) return
    const vendor = s.vendorName ? ` [${s.vendorName}]` : ''
    const qtyText = s.basis === 'lump' ? 'lump sum' : `${units(sr.units, s.unitLabel)} × ${money(s.rate)}${s.basis === 'thousand' ? '/1,000' : ''}`
    const fixed = s.fixed ? ` + fixed ${money(s.fixed)}` : ''
    const min = sr.minimumApplied ? ` (minimum ${money(s.minimum)})` : ''
    lines.push(`${s.name}${vendor}: ${qtyText}${fixed}${min} = cost ${money(sr.cost)}, price ${money(sr.price)} @ ${sr.pct}%`)
  })
  lines.push('')
  lines.push(`Cost ${money(r.cost)} (fixed ${money(r.fixedCost)}, variable ${money(r.variableCost)})`)
  if (r.buffer) lines.push(`Buffer ${money(r.buffer)}`)
  lines.push(`Price ${money(r.price)} | ${money2(r.perPiece)}/pc | ${money(r.perThousand)}/1,000`)
  lines.push(`Profit ${money(r.profit)} | margin ${pct(r.marginPct)} | markup ${pct(r.markupPct)}`)
  lines.push(`GST ${e.pricing.gstPct}% ${money(r.gst)} | Total ${money(r.grandTotal)}`)
  return lines.join('\n')
}
