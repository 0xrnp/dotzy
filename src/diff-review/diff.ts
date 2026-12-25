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
}

export interface DiffPart {
  /** Stays the same while the part does, also when lines above it come or go. */
  id: string
  /** The first and the last line, in the file after the change. */
  from: number
  to: number
  added: number
  removed: number
  /** The function or the heading it is in, if the diff says so. */
  near: string
  lines: readonly DiffLine[]
}

const HUNK = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/

/** Short, and the same for the same text. Not for secrets. */
function hash(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0
  return h.toString(36)
}

interface Draft {
  start: number
  near: string
  lines: DiffLine[]
}

/** The parts of a file's change, each with the id under which `decisions` keeps it. */
export function partsOf(file: DiffFile): DiffPart[] {
  const raw = String(file.diff ?? '')
    .replaceAll('\r\n', '\n')
    .replace(/\n$/, '')
    .split('\n')
  const drafts: Draft[] = []
  const hasHunks = raw.some((line) => HUNK.test(line))
  // Without them it is one part from the first line, as in `CodeBlock`.
  if (!hasHunks && raw.some((line) => /^[+-]/.test(line) && !/^(\+\+\+|---) /.test(line)))
    drafts.push({ start: 1, near: '', lines: [] })
  let number = 1
  raw.forEach((line, i) => {
    const head = HUNK.exec(line)
    if (head) {
      const [, start = '1', near = ''] = head
      number = Number(start)
      drafts.push({ start: number, near, lines: [] })
      return
    }
    const draft = drafts.at(-1)
    const sign = line.charAt(0)
    // Every line of a part begins with one of these. An empty one lost its space on the way. How
    // many there should be stands in the head, but what a model wrote is often wrong there.
    if (!draft || !' +-'.includes(sign)) return
    const isName =
      (line.startsWith('--- ') && raw[i + 1]?.startsWith('+++ ')) ||
      (line.startsWith('+++ ') && raw[i - 1]?.startsWith('--- '))
    if (isName && (!hasHunks || HUNK.test(raw[line.startsWith('---') ? i + 2 : i + 1] ?? '')))
      return
    const change = sign === '+' ? 'added' : sign === '-' ? 'removed' : undefined
    draft.lines.push({
      text: line.slice(1),
      change,
      number: change === 'removed' ? undefined : number++,
    })
  })
  const place = file.id ?? file.path
  const seen = new Map<string, number>()
  return (drafts.length > 0 ? drafts : [{ start: 0, near: '', lines: [] }]).map(
    ({ start, near, lines }) => {
      const count = (change: DiffLine['change']) =>
        lines.reduce((sum, line) => sum + (line.change === change ? 1 : 0), 0)
      const removed = count('removed')
      const key = `${place} ${hash(lines.map(({ text, change }) => `${change} ${text}`).join('\n'))}`
      const times = (seen.get(key) ?? 0) + 1
      seen.set(key, times)
      return {
        id: times > 1 ? `${key} ${times}` : key,
        from: start,
        to: Math.max(start, start + lines.length - removed - 1),
        added: count('added'),
        removed,
        near,
        lines,
      }
    },
  )
}
