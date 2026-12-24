/** Letters narrower than this are drawn with too few wires to look good. */
const LETTER = 50

/**
 * Breaks a name at its spaces, only when one line would make the letters too small, and a word that
 * is too long by itself at its hyphens. A name with a
 * line break of its own is left alone.
 */
export function fitName(name: string, width: number): string {
  if (width === 0 || name.includes('\n')) return name
  const most = width / LETTER
  const lines: string[] = []
  for (const word of name.split(/\s+/).filter(Boolean)) {
    const parts = word.length > most ? word.split(/(?<=-)/) : [word]
    parts.forEach((part, i) => {
      const last = lines.at(-1)
      const joint = i === 0 ? ' ' : ''
      if (last !== undefined && last.length + joint.length + part.length <= most) {
        lines[lines.length - 1] = last + joint + part
      } else lines.push(part)
    })
  }
  return lines.join('\n')
}
