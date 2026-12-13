// What the browser prints (and saves as PDF) for a quote or an internal sheet.

import { validTill } from '../../data/messages'
import { specLine } from '../../data/steps'
import type { Estimate, Settings } from '../../data/types'
import { dateIN, money, money2, n, pct, units } from '../../engine/format'
import { rateText } from '../../engine/template'
import type { QuantityResult } from '../../engine/types'

function Letterhead({ s, title, e }: { s: Settings; title: string; e: Estimate }) {
  return (
    <div className="head">
      <div>
        <h1>{s.company}</h1>
        {s.address && <div className="muted">{s.address}</div>}
        <div className="muted">
          {[s.phone, s.email].filter(Boolean).join(' · ')}
          {s.gstin ? ` · GSTIN ${s.gstin}` : ''}
        </div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <div style={{ fontSize: '14pt', fontWeight: 700 }}>{title}</div>
        <div>No. {e.number || 'draft'}</div>
        <div>Date {dateIN(new Date())}</div>
      </div>
    </div>
  )
}

export function ClientQuoteSheet({ e, results, s }: { e: Estimate; results: QuantityResult[]; s: Settings }) {
  const basis = e.pricing.quoteBasis
  return (
    <div className="print-sheet">
      <Letterhead s={s} title="QUOTATION" e={e} />
      <p>
        To: <b>{e.client || '—'}</b>
      </p>
      <p>
        <b>{e.title || 'Printing job'}</b>
        <br />
        {specLine(e)}
      </p>
      <table>
        <thead>
          <tr>
            <th>Quantity</th>
            <th className="r">Rate</th>
            <th className="r">Amount</th>
            <th className="r">GST {e.pricing.gstPct}%</th>
            <th className="r">Total</th>
          </tr>
        </thead>
        <tbody>
          {results.map((r) => (
            <tr key={r.qty}>
              <td>{n(r.qty)} pcs</td>
              <td className="r">{basis === 'lump' ? '—' : rateText(r, basis)}</td>
              <td className="r">{money(r.price)}</td>
              <td className="r">{money(r.gst)}</td>
              <td className="r">
                <b>{money(r.grandTotal)}</b>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Delivery: {e.deliveryDays}
        <br />
        Payment: {e.paymentTerms}
        <br />
        Valid until: {dateIN(validTill(e))}
      </p>
      {e.notes && <p>{e.notes}</p>}
      {s.quoteFooter && <p className="muted">{s.quoteFooter}</p>}
      <p style={{ marginTop: 40 }}>For {s.company}</p>
    </div>
  )
}

export function InternalSheet({ e, results, s }: { e: Estimate; results: QuantityResult[]; s: Settings }) {
  const steps = e.steps.filter((x) => x.enabled)
  return (
    <div className="print-sheet">
      <Letterhead s={s} title="INTERNAL COST SHEET" e={e} />
      <p>
        <b>{e.title}</b> for {e.client || '—'} · {specLine(e)}
        <br />
        <span className="muted">Not for the client. Markup on cost unless stated. Pricing: {e.pricing.mode} {e.pricing.pct}%.</span>
      </p>
      {results.map((r) => (
        <div key={r.qty} style={{ breakInside: 'avoid' }}>
          <h2>{n(r.qty)} pcs</h2>
          <table>
            <thead>
              <tr>
                <th>Step</th>
                <th>Vendor</th>
                <th className="r">Units</th>
                <th className="r">Cost</th>
                <th className="r">%</th>
                <th className="r">Price</th>
              </tr>
            </thead>
            <tbody>
              {r.steps.map((sr, i) => (
                <tr key={sr.stepId}>
                  <td>{sr.name}</td>
                  <td>{steps[i]?.vendorName ?? ''}</td>
                  <td className="r">{steps[i]?.basis === 'lump' ? 'lump' : units(sr.units, steps[i]?.unitLabel ?? '')}</td>
                  <td className="r">
                    {money(sr.cost)}
                    {sr.minimumApplied ? ' (min)' : ''}
                  </td>
                  <td className="r">{sr.pct}</td>
                  <td className="r">{money(sr.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Cost {money(r.cost)} (fixed {money(r.fixedCost)}) · Price {money(r.price)} ({money2(r.perPiece)}/pc) · Profit{' '}
            <b>{money(r.profit)}</b> · Margin {pct(r.marginPct)} · Markup {pct(r.markupPct)}
          </p>
        </div>
      ))}
    </div>
  )
}
