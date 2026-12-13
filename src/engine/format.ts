// Indian-style number and money formatting.

const inr0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const inr2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 })

/** ₹1,23,456 or ₹1,23,456.50 when there are paise. */
export function money(x: number): string {
  if (!Number.isFinite(x)) return '—'
  const r = Math.round(x * 100) / 100
  return '₹' + (Number.isInteger(r) ? inr0.format(r) : inr2.format(r))
}

/** Always two decimals, for per-piece rates. */
export function money2(x: number): string {
  if (!Number.isFinite(x)) return '—'
  return '₹' + inr2.format(Math.round(x * 100) / 100)
}

export function n(x: number): string {
  if (!Number.isFinite(x)) return '—'
  return num.format(x)
}

export function pct(x: number): string {
  if (!Number.isFinite(x)) return '—'
  return `${(Math.round(x * 10) / 10).toFixed(1)}%`
}

export function dateIN(d: Date): string {
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** "3 boxes", "1 sheet", "73.6 kg". */
export function units(count: number, unit: string): string {
  const u = unit.trim()
  if (!u) return n(count)
  const noPlural = ['kg', 'g', 'gsm', 'mm', 'cm', 'in', 'lump']
  let word = u
  if (count !== 1 && !noPlural.includes(u.toLowerCase()) && !/s$/i.test(u)) {
    word = /(x|ch|sh)$/i.test(u) ? `${u}es` : `${u}s`
  }
  return `${n(count)} ${word}`
}
