export interface DiffFile {
  /** The path when left out. */
  id?: string | undefined
  path: string
  /** Where it was before, if it moved. */
  was?: string | undefined
  /** What changed, as `git diff` writes it. The lines before the first `@@` can be left out. */
  diff: string
  /** Colours the code, as in `CodeBlock`. */
  language?: string | undefined
}

export interface DiffLine {
  text: string
  change: 'added' | 'removed' | undefined
  /** In the file after the change, so a removed line has none. */
  number: number | undefined
  /** It ends with a carriage return before the line break, as on Windows. */
  cr?: true | undefined
  /** The file ends here, without a line break. */
  last?: true | undefined
  /** The diff has no sign before it, so nobody knows what it stands for. `text` is all of it. */
  unsigned?: true | undefined
}

/** What a diff says about the file beside its lines. */
export type DiffNote =
  | { kind: 'new'; mode?: string | undefined }
  | { kind: 'deleted' }
  | { kind: 'binary' }
  | { kind: 'mode'; from: string; to: string }
  | { kind: 'moved'; from: string }
  | { kind: 'copied'; from: string }
  /** A line that says none of these, as it came. */
  | { kind: 'other'; text: string }

export interface DiffPart {
  /**
   * Stays the same while the part does, also when lines above it come or go. All of its text is in
   * it, so no other change can ever pass for this one.
   */
  id: string
  /** The first and the last line, in the file after the change. */
  from: number
  to: number
  added: number
  removed: number
  /** The function or the heading it is in, if the diff says so. */
  near: string
  /** What stands before its lines, such as that the file is new or can be run now. */
  notes: readonly DiffNote[]
  lines: readonly DiffLine[]
}

const HUNK = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?([\s\S]*)$/

/** Git writes a name with other letters as bytes in quotes: `"b/\303\251.ts"`. */
function nameOf(written: string): string {
  const quoted = /^"((?:[^"\\]|\\.)*)"$/.exec(written)?.[1]
  // Some write the time after it. Anything else there is not theirs, and has to be seen.
  if (quoted === undefined) return written.replace(TIME, '')
  const bytes = quoted.match(/\\[0-7]{3}|\\.|[^\\]+/g)?.flatMap((piece) => {
    if (/^\\[0-7]/.test(piece)) return [Number.parseInt(piece.slice(1), 8)]
    const plain = piece.startsWith('\\') ? (ESCAPES[piece.charAt(1)] ?? piece.charAt(1)) : piece
    return [...new TextEncoder().encode(plain)]
  })
  return new TextDecoder().decode(Uint8Array.from(bytes ?? []))
}
const TIME = /\t(\d{4}-\d\d-\d\d[ T\d:.+Z-]*|[A-Z][a-z]{2} [A-Z][a-z]{2} [ \d:]+)?$/
const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t' }

/** Whether a name in a diff is that of the file. Git puts `a/` or `b/` before it. */
function isPath(written: string, path: string | undefined): boolean {
  if (path === undefined) return false
  const own = path.replace(/^\.\//, '')
  const name = nameOf(written)
  return [name, name.replace(/^[a-z]\//, '')].some(
    (one) => one === own || (/^([/~]|[a-z]:)/i.test(own) && one !== '' && own.endsWith(`/${one}`)),
  )
}

/** The two names after `diff --git`. They are the same, or lines about the move follow. */
function isPair(names: string, path: string): boolean {
  const quoted = names.match(/^("(?:[^"\\]|\\.)*") ("(?:[^"\\]|\\.)*")$/)
  const middle = (names.length - 1) / 2
  const both = quoted ? quoted.slice(1) : [names.slice(0, middle), names.slice(middle + 1)]
  return both.every((name) => isPath(name, path))
}

/** Reads the lines before a part. What it does not know, or is not sure of, it keeps as it is. */
class Head {
  readonly notes: DiffNote[] = []
  readonly #path: string
  #was: string | undefined
  #mode: string | undefined
  #hasBytes = false

  constructor(file: DiffFile) {
    this.#path = String(file.path)
    this.#was = file.was
  }

  /** Whether a diff can begin with this line when it has no `@@`. */
  static begins(line: string, before: string | undefined, after: string | undefined): boolean {
    if (line.startsWith('--- ')) return after?.startsWith('+++ ') ?? false
    if (line.startsWith('+++ ')) return before?.startsWith('--- ') ?? false
    return /^(diff --git|index|(old|new|new file|deleted file) mode|(dis)?similarity index|(rename|copy) (from|to)|Binary files|GIT binary patch)\b/.test(
      line,
    )
  }

  read(line: string, isSure: boolean): void {
    if (line === '' || (isSure && this.#knows(line))) return
    this.notes.push({ kind: 'other', text: line })
  }

  /** Whether all that the line says is in the notes now, or on the page anyway. */
  #knows(line: string): boolean {
    const [, word = '', rest = ''] =
      /^(diff --git|index|(?:old|new|new file|deleted file) mode|(?:dis)?similarity index|(?:rename|copy) (?:from|to)|---|\+\+\+) ([\s\S]*)$/.exec(
        line,
      ) ?? []
    switch (word) {
      case 'diff --git':
        return isPair(rest, this.#path) || (this.#was !== undefined && this.#isMove(rest))
      case 'index':
      case 'similarity index':
      case 'dissimilarity index':
        return /^[\da-f]+(\.\.[\da-f]+( \d+)?|%)$/.test(rest)
      case 'old mode':
        this.#mode = rest
        // It is a note of its own until the new one comes.
        return false
      case 'new mode': {
        const last = this.notes.at(-1)
        if (last?.kind !== 'other' || last.text !== `old mode ${this.#mode}`) return false
        this.notes.pop()
        return this.#note({ kind: 'mode', from: last.text.slice('old mode '.length), to: rest })
      }
      case 'new file mode':
        return this.#note({ kind: 'new', mode: rest })
      case 'deleted file mode':
        return this.#note({ kind: 'deleted' })
      case 'rename from':
      case 'copy from': {
        if (word === 'rename from' && isPath(rest, this.#was)) return true
        const from = nameOf(rest)
        this.#was = from
        return this.#note({ kind: word === 'rename from' ? 'moved' : 'copied', from })
      }
      case 'rename to':
      case 'copy to':
        return isPath(rest, this.#path)
      case '---':
        if (nameOf(rest) === '/dev/null') return this.#has('new') || this.#note({ kind: 'new' })
        return isPath(rest, this.#path) || isPath(rest, this.#was)
      case '+++':
        if (nameOf(rest) === '/dev/null')
          return this.#has('deleted') || this.#note({ kind: 'deleted' })
        return isPath(rest, this.#path)
    }
    const binary = /^Binary files ([\s\S]+) and ([\s\S]+) differ$/.exec(line)?.slice(1)
    if (line === 'GIT binary patch' || binary?.every((name) => this.#isKnown(name))) {
      if (!binary) this.#hasBytes = true
      return this.#has('binary') || this.#note({ kind: 'binary' })
    }
    // The bytes themselves, as letters that nobody can read.
    return (
      this.#hasBytes &&
      /^((literal|delta) \d+|[A-Za-z][\w!#$%&()*+;<=>?@^`{|}~-]{5,65})$/.test(line)
    )
  }

  #isKnown = (name: string) =>
    name === '/dev/null' || isPath(name, this.#path) || isPath(name, this.#was)
  #isMove(names: string): boolean {
    const at = names.indexOf(' b/')
    return isPath(names.slice(0, at), this.#was) && isPath(names.slice(at + 1), this.#path)
  }
  #has = (kind: DiffNote['kind']) => this.notes.some((note) => note.kind === kind)
  #note(note: DiffNote): true {
    this.notes.push(note)
    return true
  }
}

interface Draft {
  start: number
  near: string
  notes: readonly DiffNote[]
  lines: DiffLine[]
}

/** The lines of a diff, without the ends that it only got on its way here. */
function split(diff: string): string[] {
  const raw = diff.replace(/\n$/, '').split('\n')
  // Git itself never ends the head of a part that way.
  const isSent =
    raw.some((line) => line.startsWith('@@ ') && line.endsWith('\r')) &&
    raw.every((line, i) => line.endsWith('\r') || i === raw.length - 1)
  return isSent ? raw.map((line) => line.replace(/\r$/, '')) : raw
}

/** The parts of a file's change, each with the id under which `decisions` keeps it. */
export function partsOf(file: DiffFile): DiffPart[] {
  const raw = split(String(file.diff ?? ''))
  const bare = raw.map((line) => line.replace(/\r$/, ''))
  const drafts: Draft[] = []
  const hasHunks = bare.some((line) => HUNK.test(line))
  let head: Head | null = new Head(file)
  let isSure = true
  let number = 1
  /** Lines that still belong to the part, as its head says. A model often counts wrong. */
  let before = 0
  let after = 0

  for (const [i, line] of bare.entries()) {
    const found = HUNK.exec(line)
    if (found) {
      const [, old = '1', start = '1', now = '1', near = ''] = found
      number = Number(start)
      before = Number(old)
      after = Number(now)
      drafts.push({ start: number, near, notes: head?.notes ?? [], lines: [] })
      head = null
      continue
    }
    // Only where the part is over can these be names, and not lines that look like it.
    const isOver = before <= 0 && after <= 0
    const isNames =
      isOver &&
      line.startsWith('--- ') &&
      bare[i + 1]?.startsWith('+++ ') &&
      HUNK.test(bare[i + 2] ?? '')
    if (!head && hasHunks && (line.startsWith('diff --git ') || isNames)) {
      head = new Head(file)
      isSure = isOver
    }
    if (head) {
      if (hasHunks || line === '' || Head.begins(line, bare[i - 1], bare[i + 1])) {
        head.read(line, isSure)
        continue
      }
      // Without places it is one part from the first line, as in `CodeBlock`.
      drafts.push({ start: 1, near: '', notes: head.notes, lines: [] })
      head = null
    }
    const lines = drafts.at(-1)?.lines
    if (!lines) continue
    const last = lines.at(-1)
    if (last && /^\\ No newline/i.test(line)) {
      last.last = true
      continue
    }
    const sign = line.charAt(0)
    const change = sign === '+' ? 'added' : sign === '-' ? 'removed' : undefined
    if (change !== 'added') before--
    if (change !== 'removed') after--
    // An empty one only lost its space on the way.
    const isUnsigned = change === undefined && sign !== ' ' && sign !== ''
    lines.push({
      text: isUnsigned ? line : line.slice(1),
      change,
      number: change === 'removed' ? undefined : number++,
      ...(raw[i] === line ? {} : { cr: true }),
      ...(isUnsigned ? { unsigned: true } : {}),
    })
  }
  // It can end with a file that only moved, or with none at all.
  const rest: readonly DiffNote[] = head?.notes ?? []
  if (rest.length > 0 || drafts.length === 0)
    drafts.push({ start: 0, near: '', notes: rest, lines: [] })
  return named(drafts, file.id ?? file.path)
}

function named(drafts: readonly Draft[], place: string): DiffPart[] {
  const keys = drafts.map(({ near, notes, lines }) =>
    JSON.stringify([
      place,
      near,
      notes,
      lines.map(({ text, change, cr, last, unsigned }) => [change, text, cr, last, unsigned]),
    ]),
  )
  const all = new Map<string, number>()
  for (const key of keys) all.set(key, (all.get(key) ?? 0) + 1)
  const seen = new Map<string, number>()
  return drafts.map(({ start, near, notes, lines }, i) => {
    const count = (change: DiffLine['change']) =>
      lines.reduce((sum, line) => sum + (line.change === change ? 1 : 0), 0)
    const removed = count('removed')
    const key = keys[i] ?? ''
    const equal = all.get(key) ?? 1
    const time = (seen.get(key) ?? 0) + 1
    seen.set(key, time)
    return {
      // With one more or one less of them, nobody can say which of them was decided.
      id: equal > 1 ? `${key} ${time} of ${equal}` : key,
      from: start,
      to: Math.max(start, start + lines.length - removed - 1),
      added: count('added'),
      removed,
      near,
      notes,
      lines,
    }
  })
}
