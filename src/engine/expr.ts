// A small, safe formula evaluator for quantity drivers such as
// "impressions", "ceil(qty / carton_capacity)" or "ceilTo(net_sheets, 1000)".
// No eval(): formulas are tokenised and parsed into a tree, then evaluated
// against a dictionary of numeric variables.

export class ExprError extends Error {}

type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: string; a: Node; b: Node }
  | { t: 'call'; fn: string; args: Node[] }

type Token = { k: 'num'; v: number } | { k: 'id'; v: string } | { k: 'op'; v: string }

const FUNCTIONS: Record<string, (...a: number[]) => number> = {
  ceil: (x) => Math.ceil(x - 1e-9),
  floor: (x) => Math.floor(x + 1e-9),
  round: (x) => Math.round(x),
  abs: (x) => Math.abs(x),
  max: (...a) => Math.max(...a),
  min: (...a) => Math.min(...a),
  // round x up to the next multiple of step, e.g. ceilTo(1240, 1000) = 2000
  ceilTo: (x, step) => (step > 0 ? Math.ceil(x / step - 1e-9) * step : x),
  // if(condition, then, else): condition is true when it is not 0
  if: (c, a, b) => (c !== 0 ? a : b),
}

const FUNCTION_ARITY: Record<string, [number, number]> = {
  ceil: [1, 1],
  floor: [1, 1],
  round: [1, 1],
  abs: [1, 1],
  max: [1, 20],
  min: [1, 20],
  ceilTo: [2, 2],
  if: [3, 3],
}

export const FUNCTION_NAMES = Object.keys(FUNCTIONS)

function tokenize(src: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < src.length) {
    const c = src.charAt(i)
    if (c === ' ' || c === '\t' || c === '\n') {
      i++
      continue
    }
    if (/[0-9.]/.test(c)) {
      let j = i
      while (j < src.length && /[0-9.]/.test(src.charAt(j))) j++
      const text = src.slice(i, j)
      const v = Number(text)
      if (!Number.isFinite(v) || text.split('.').length > 2) throw new ExprError(`Bad number "${text}"`)
      out.push({ k: 'num', v })
      i = j
      continue
    }
    if (/[A-Za-z_]/.test(c)) {
      let j = i
      while (j < src.length && /[A-Za-z0-9_]/.test(src.charAt(j))) j++
      out.push({ k: 'id', v: src.slice(i, j) })
      i = j
      continue
    }
    const two = src.slice(i, i + 2)
    if (['>=', '<=', '==', '!='].includes(two)) {
      out.push({ k: 'op', v: two })
      i += 2
      continue
    }
    if ('+-*/^%(),<>'.includes(c)) {
      out.push({ k: 'op', v: c })
      i++
      continue
    }
    throw new ExprError(`Unexpected character "${c}"`)
  }
  return out
}

class Parser {
  private pos = 0
  private readonly toks: Token[]
  constructor(toks: Token[]) {
    this.toks = toks
  }

  parse(): Node {
    if (this.toks.length === 0) throw new ExprError('Formula is empty')
    const n = this.comparison()
    if (this.pos < this.toks.length) throw new ExprError('Unexpected text after the formula')
    return n
  }

  private peek(): Token | undefined {
    return this.toks[this.pos]
  }

  private isOp(v: string): boolean {
    const t = this.peek()
    return t !== undefined && t.k === 'op' && t.v === v
  }

  private comparison(): Node {
    let a = this.additive()
    for (;;) {
      const t = this.peek()
      if (t && t.k === 'op' && ['<', '>', '<=', '>=', '==', '!='].includes(t.v)) {
        this.pos++
        a = { t: 'bin', op: t.v, a, b: this.additive() }
      } else return a
    }
  }

  private additive(): Node {
    let a = this.term()
    for (;;) {
      if (this.isOp('+') || this.isOp('-')) {
        const op = (this.toks[this.pos++] as { v: string }).v
        a = { t: 'bin', op, a, b: this.term() }
      } else return a
    }
  }

  private term(): Node {
    let a = this.unary()
    for (;;) {
      if (this.isOp('*') || this.isOp('/') || this.isOp('%')) {
        const op = (this.toks[this.pos++] as { v: string }).v
        a = { t: 'bin', op, a, b: this.unary() }
      } else return a
    }
  }

  private unary(): Node {
    if (this.isOp('-')) {
      this.pos++
      return { t: 'neg', a: this.unary() }
    }
    if (this.isOp('+')) {
      this.pos++
      return this.unary()
    }
    return this.power()
  }

  private power(): Node {
    const base = this.primary()
    if (this.isOp('^')) {
      this.pos++
      return { t: 'bin', op: '^', a: base, b: this.unary() }
    }
    return base
  }

  private primary(): Node {
    const t = this.peek()
    if (!t) throw new ExprError('Formula ends too early')
    if (t.k === 'num') {
      this.pos++
      return { t: 'num', v: t.v }
    }
    if (t.k === 'id') {
      this.pos++
      if (this.isOp('(')) {
        this.pos++
        const args: Node[] = []
        if (!this.isOp(')')) {
          args.push(this.comparison())
          while (this.isOp(',')) {
            this.pos++
            args.push(this.comparison())
          }
        }
        if (!this.isOp(')')) throw new ExprError(`Missing ")" after ${t.v}(`)
        this.pos++
        const arity = FUNCTION_ARITY[t.v]
        if (!arity) throw new ExprError(`Unknown function "${t.v}"`)
        if (args.length < arity[0] || args.length > arity[1])
          throw new ExprError(`${t.v}() takes ${arity[0] === arity[1] ? arity[0] : `${arity[0]}–${arity[1]}`} value(s)`)
        return { t: 'call', fn: t.v, args }
      }
      return { t: 'var', name: t.v }
    }
    if (t.k === 'op' && t.v === '(') {
      this.pos++
      const n = this.comparison()
      if (!this.isOp(')')) throw new ExprError('Missing ")"')
      this.pos++
      return n
    }
    throw new ExprError(`Unexpected "${t.v}"`)
  }
}

const cache = new Map<string, Node>()

export function parseExpr(src: string): Node {
  const hit = cache.get(src)
  if (hit) return hit
  const node = new Parser(tokenize(src)).parse()
  if (cache.size > 500) cache.clear()
  cache.set(src, node)
  return node
}

function evalNode(n: Node, vars: Record<string, number>): number {
  switch (n.t) {
    case 'num':
      return n.v
    case 'var': {
      const v = vars[n.name]
      if (v === undefined) throw new ExprError(`Unknown name "${n.name}"`)
      return v
    }
    case 'neg':
      return -evalNode(n.a, vars)
    case 'call': {
      const fn = FUNCTIONS[n.fn] as (...a: number[]) => number
      return fn(...n.args.map((a) => evalNode(a, vars)))
    }
    case 'bin': {
      const a = evalNode(n.a, vars)
      const b = evalNode(n.b, vars)
      switch (n.op) {
        case '+':
          return a + b
        case '-':
          return a - b
        case '*':
          return a * b
        case '/':
          if (b === 0) throw new ExprError('Division by zero')
          return a / b
        case '%':
          if (b === 0) throw new ExprError('Division by zero')
          return a % b
        case '^':
          return a ** b
        case '<':
          return a < b ? 1 : 0
        case '>':
          return a > b ? 1 : 0
        case '<=':
          return a <= b ? 1 : 0
        case '>=':
          return a >= b ? 1 : 0
        case '==':
          return a === b ? 1 : 0
        case '!=':
          return a !== b ? 1 : 0
      }
      throw new ExprError(`Unknown operator ${n.op}`)
    }
  }
}

export function evaluate(src: string, vars: Record<string, number>): number {
  const v = evalNode(parseExpr(src.trim()), vars)
  if (!Number.isFinite(v)) throw new ExprError('Result is not a number')
  return v
}

/** Names used in a formula, for validation messages in the UI. */
export function namesIn(src: string): string[] {
  const names = new Set<string>()
  const walk = (n: Node) => {
    if (n.t === 'var') names.add(n.name)
    else if (n.t === 'neg') walk(n.a)
    else if (n.t === 'bin') {
      walk(n.a)
      walk(n.b)
    } else if (n.t === 'call') n.args.forEach(walk)
  }
  walk(parseExpr(src.trim()))
  return [...names]
}

/** Returns an error message, or null when the formula is valid for these names. */
export function checkExpr(src: string, known: string[]): string | null {
  try {
    const missing = namesIn(src).filter((n) => !known.includes(n))
    if (missing.length) return `Unknown name: ${missing.join(', ')}`
    return null
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}
