import type { gfm } from 'micromark-extension-gfm'

export type Syntax = ReturnType<typeof gfm>
export type Construct = Exclude<NonNullable<NonNullable<Syntax['text']>[string]>, unknown[]>
type Tokenizer = Construct['tokenize']
export type Context = ThisParameterType<Tokenizer>
type State = ReturnType<Tokenizer>
type Code = Parameters<State>[0]

const DOLLAR = 36
const BACKSLASH = 92
/** `\(` is closed by `\)`, and `\[` by `\]`. */
const CLOSED_BY = new Map([
  [40, 41],
  [91, 93],
])

const endsLine = (code: Code): boolean => code === null || code < -2
const isSpace = (code: Code): boolean => code === null || code < 0 || code === 32
const isDigit = (code: Code): boolean => code !== null && code >= 48 && code <= 57

/** A line that no container holds any more, such as the first one after a quote, is not in it. */
const goesOn: Construct = {
  partial: true,
  tokenize(effects, ok, nok) {
    const next: State = (code) => (this.parser.lazy[this.now().line] ? nok(code) : ok(code))
    return (code) => {
      if (code === null) return nok(code)
      effects.enter('lineEnding')
      effects.consume(code)
      effects.exit('lineEnding')
      return next
    }
  },
}

/** The sign that ends a formula of several lines, with nothing but spaces after it. */
const lastSign = (signs: readonly number[]): Construct => ({
  partial: true,
  tokenize(effects, ok, nok) {
    let at = 0
    const after: State = (code) => {
      if (endsLine(code)) {
        effects.exit('codeFencedFence')
        return ok(code)
      }
      if (!isSpace(code)) return nok(code)
      effects.enter('whitespace')
      effects.consume(code)
      effects.exit('whitespace')
      return after
    }
    const sign: State = (code) => {
      if (code !== signs[at]) return nok(code)
      effects.consume(code)
      at += 1
      if (at < signs.length) return sign
      effects.exit('codeFencedFenceSequence')
      return after
    }
    return (code) => {
      effects.enter('codeFencedFence')
      effects.enter('codeFencedFenceSequence')
      return sign(code)
    }
  },
})

/** `$$` or `\[` at the start of a line, to the same at the end of one. */
const block: Construct = {
  name: 'dotzyMathBlock',
  concrete: true,
  tokenize(effects, ok, nok) {
    const { interrupt } = this
    let closing: Construct
    let closes: Code = DOLLAR
    let firstLine = true

    const after: State = (code) => {
      effects.exit('codeFenced')
      return ok(code)
    }
    const lineEnd: State = (code) => {
      // Enough to know that it is one, which is all that the paragraph before it asks.
      if (interrupt) return ok(code)
      return effects.check(goesOn, nextLine, after)(code)
    }
    const nextLine: State = (code) => {
      firstLine = false
      effects.enter('lineEnding')
      effects.consume(code)
      effects.exit('lineEnding')
      return start
    }
    const start: State = (code) => {
      if (endsLine(code)) return lineEnd(code)
      if (code === closes) return effects.attempt(closing, after, signInside)(code)
      effects.enter('codeFlowValue')
      return inside(code)
    }
    /** One that does not end the formula. On its first line, `$$a$$ and more` is a sentence. */
    const signInside: State = (code) => {
      effects.enter('codeFlowValue')
      effects.consume(code)
      const second = code === DOLLAR ? DOLLAR : 93
      return firstLine ? (next) => (next === second ? nok(next) : inside(next)) : inside
    }
    const inside: State = (code) => {
      if (endsLine(code) || code === closes) {
        effects.exit('codeFlowValue')
        return start(code)
      }
      effects.consume(code)
      return inside
    }
    const opened: State = (code) => {
      // `$$$` is a price tag or a joke.
      if (closes === DOLLAR && code === DOLLAR) return nok(code)
      effects.exit('codeFencedFenceSequence')
      effects.exit('codeFencedFence')
      return start(code)
    }
    return (code) => {
      effects.enter('codeFenced')
      effects.enter('codeFencedFence')
      effects.enter('codeFencedFenceSequence')
      effects.consume(code)
      closes = code
      return (next) => {
        if (next === null || next !== (code === DOLLAR ? DOLLAR : 91)) return nok(next)
        closing = lastSign(code === DOLLAR ? [DOLLAR, DOLLAR] : [BACKSLASH, 93])
        effects.consume(next)
        return opened
      }
    }
  },
}

/** `$a$`, `$$a$$`, `\(a\)` and `\[a\]` in a sentence. */
function inline(): Construct {
  /** Where a sign found no partner before the end, a later one cannot find it either. */
  const alone = new WeakMap<Context, Set<string>>()

  return {
    name: 'dotzyMath',
    previous: (code) => code !== DOLLAR,
    tokenize(effects, ok, nok) {
      let kind = ''
      let double = false
      let ending: Code = DOLLAR
      let empty = true
      let spaceBefore = false

      const never: State = (code) => {
        const known = alone.get(this) ?? new Set()
        alone.set(this, known.add(kind))
        return nok(code)
      }
      const between: State = (code) => {
        if (code === null) return never(code)
        if (code < -2) {
          effects.enter('lineEnding')
          effects.consume(code)
          effects.exit('lineEnding')
          spaceBefore = true
          return between
        }
        if (code === ending || code === BACKSLASH) return sign(code)
        effects.enter('codeTextData')
        return data(code)
      }
      const data: State = (code) => {
        if (endsLine(code) || code === ending || code === BACKSLASH) {
          effects.exit('codeTextData')
          return between(code)
        }
        effects.consume(code)
        empty = false
        spaceBefore = isSpace(code)
        return data
      }
      const sign: State = (code) => {
        const token = effects.enter('codeTextSequence')
        const isData: State = (next) => {
          token.type = 'codeTextData'
          empty = false
          spaceBefore = false
          return data(next)
        }
        const done: State = (next) => {
          effects.exit('codeTextSequence')
          effects.exit('codeText')
          return ok(next)
        }
        effects.consume(code)
        if (code === BACKSLASH) {
          return (next) => {
            // `\$` in a formula is a dollar, and `\\` a new line.
            if (next === null || endsLine(next)) return isData(next)
            effects.consume(next)
            return kind !== '$' && kind !== '$$' && next === ending && !empty ? done : isData
          }
        }
        if (double) {
          return (next) => {
            if (next !== DOLLAR || empty) return isData(next)
            effects.consume(next)
            return done
          }
        }
        // As Pandoc does it, so that "from $5 to $10" stays what it is.
        const wasSpace = spaceBefore
        return (next) => (wasSpace || isDigit(next) ? nok(next) : done(next))
      }
      const begin: State = (code) => {
        if (alone.get(this)?.has(kind)) return nok(code)
        effects.exit('codeTextSequence')
        return between(code)
      }
      return (code) => {
        effects.enter('codeText')
        effects.enter('codeTextSequence')
        effects.consume(code)
        return (next) => {
          if (code === BACKSLASH) {
            const closer = next === null ? undefined : CLOSED_BY.get(next)
            if (closer === undefined) return nok(next)
            effects.consume(next)
            ending = closer
            kind = String(closer)
            return begin
          }
          if (next === DOLLAR) {
            effects.consume(next)
            double = true
            kind = '$$'
            return (third) => (third === DOLLAR ? nok(third) : begin(third))
          }
          kind = '$'
          return isSpace(next) ? nok(next) : begin(next)
        }
      }
    },
  }
}

/**
 * Formulas. They come out as code, because that is what they are to whoever cannot draw them: the
 * sign that they start with in the text tells them apart.
 */
export function math(withBackslash: boolean, withBlocks: boolean): Syntax {
  const text = inline()
  return {
    ...(withBlocks && {
      flow: { [DOLLAR]: block, ...(withBackslash && { [BACKSLASH]: block }) },
    }),
    text: { [DOLLAR]: text, ...(withBackslash && { [BACKSLASH]: text }) },
  }
}

export const isMath = (source: string, start: number | undefined) =>
  start !== undefined && /[$\\]/.test(source.charAt(start))
