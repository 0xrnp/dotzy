const COLORS = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const

export type AnsiColor = (typeof COLORS)[number] | 'gray'

export interface AnsiStyle {
  color?: AnsiColor | undefined
  background?: AnsiColor | undefined
  bold?: boolean
  dim?: boolean
  italic?: boolean
  underline?: boolean
  strike?: boolean
  inverse?: boolean
}

export interface AnsiPiece {
  text: string
  style: AnsiStyle
}

export interface AnsiLine {
  pieces: AnsiPiece[]
  /** What the next line starts with. */
  style: AnsiStyle
}

export const PLAIN: AnsiStyle = {}

const TAB = 9
const BELL = '\u0007'
const RETURN = 13
const ESCAPE = 27
/** Escapes that carry a string up to a terminator: links, window titles and the like. */
const STRINGS = ']PX^_'

const between = (code: number, from: number, to: number) => code >= from && code <= to

/** The 16 basic colours. The rest have no counterpart here, so the text takes its usual colour. */
const basic = (n: number): AnsiColor | undefined => (n === 8 ? 'gray' : COLORS[n < 8 ? n : n - 8])

function restyle(style: AnsiStyle, codes: string): AnsiStyle {
  let next = { ...style }
  // `38:5:1` is one code in newer programs, `38;5;1` is the same in three.
  const queue = codes.split(';').map((code) => code.split(':').map(Number))
  for (let i = 0; i < queue.length; i++) {
    const [code = 0, ...inline] = queue[i] ?? []
    if (code === 0) next = {}
    else if (code === 1) next.bold = true
    else if (code === 2) next.dim = true
    else if (code === 3) next.italic = true
    else if (code === 4) next.underline = inline[0] !== 0
    else if (code === 7) next.inverse = true
    else if (code === 9) next.strike = true
    else if (code === 22) Object.assign(next, { bold: false, dim: false })
    else if (code === 23) next.italic = false
    else if (code === 24) next.underline = false
    else if (code === 27) next.inverse = false
    else if (code === 29) next.strike = false
    else if (code === 39) next.color = undefined
    else if (code === 49) next.background = undefined
    else if (code === 38 || code === 48) {
      const [mode, index = -1] = inline.length ? inline : queue.slice(i + 1).map(([n]) => n)
      if (!inline.length) i += mode === 5 ? 2 : mode === 2 ? 4 : 0
      const color = mode === 5 && index < 16 ? basic(index) : undefined
      if (code === 38) next.color = color
      else next.background = color
    } else if (between(code, 30, 37)) next.color = COLORS[code - 30]
    else if (between(code, 40, 47)) next.background = COLORS[code - 40]
    else if (between(code, 90, 97)) next.color = basic(code - 82)
    else if (between(code, 100, 107)) next.background = basic(code - 92)
  }
  return next
}

/**
 * Splits a line of program output into styled text. Everything that is not a style is dropped, and
 * a sequence that was cut short takes nothing but itself with it. The result is only ever text.
 */
export function parseAnsi(line: string, from: AnsiStyle = PLAIN): AnsiLine {
  let pieces: AnsiPiece[] = []
  let style = from
  let start = 0
  let terminated = true

  const take = (end: number) => {
    if (end <= start) return
    const text = line.slice(start, end)
    const last = pieces.at(-1)
    if (last?.style === style) last.text += text
    else pieces.push({ text, style })
  }

  /** Where the escape at `at` ends. */
  const skip = (at: number): number => {
    const kind = line[at + 1]
    if (kind === undefined) return at + 1
    if (kind === '[') {
      let end = at + 2
      while (between(line.charCodeAt(end), 0x30, 0x3f)) end++
      const codes = line.slice(at + 2, end)
      while (between(line.charCodeAt(end), 0x20, 0x2f)) end++
      if (!between(line.charCodeAt(end), 0x40, 0x7e)) return end
      if (line[end] === 'm' && /^[\d;:]*$/.test(codes)) style = restyle(style, codes)
      return end + 1
    }
    if (STRINGS.includes(kind)) {
      // Looked for once, or a line full of unfinished ones would take ages.
      if (!terminated) return at + 2
      const bell = line.indexOf(BELL, at)
      const slash = line.indexOf('\u001b\\', at + 2)
      terminated = bell >= 0 || slash >= 0
      if (!terminated) return at + 2
      return slash < 0 || (bell >= 0 && bell < slash) ? bell + 1 : slash + 2
    }
    let end = at + 1
    while (between(line.charCodeAt(end), 0x20, 0x2f)) end++
    return between(line.charCodeAt(end), 0x30, 0x7e) ? end + 1 : end
  }

  for (let i = 0; i < line.length; ) {
    const code = line.charCodeAt(i)
    const control = (code < 32 && code !== TAB) || between(code, 127, 159)
    if (!control) {
      i++
      continue
    }
    take(i)
    if (code === ESCAPE) i = skip(i)
    else {
      i++
      // Going back to the start writes over the line, as progress bars do.
      if (code === RETURN && i < line.length) pieces = []
    }
    start = i
  }
  take(line.length)
  return { pieces, style }
}
