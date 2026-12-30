export interface KeyValue {
  name: string
  value: string
}

const isObject = (one: unknown): one is Record<string, unknown> =>
  typeof one === 'object' && one !== null && !Array.isArray(one)
const textOf = (one: unknown) =>
  typeof one === 'object' && one !== null ? JSON.stringify(one) : String(one ?? '')

/** An object, or a list of `{ name, value }`. */
function fromJson(text: string): KeyValue[] | null {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return null
  }
  if (isObject(data)) {
    return Object.entries(data).map(([name, value]) => ({ name, value: textOf(value) }))
  }
  if (!Array.isArray(data)) return null
  const rows = data.flatMap((one: unknown) => {
    const name = isObject(one) ? (one.name ?? one.key) : undefined
    return isObject(one) && typeof name === 'string' ? [{ name, value: textOf(one.value) }] : []
  })
  return rows.length === data.length ? rows : null
}

const ESCAPED: Readonly<Record<string, string>> = { n: '\n', r: '\r', t: '\t' }

/** The text in the quotes that open at `start`, which can go over several lines. */
function quoted(text: string, start: number): { value: string; end: number } | null {
  const quote = text[start]
  if (quote !== '"' && quote !== "'" && quote !== '`') return null
  let end = start + 1
  while (end < text.length && text[end] !== quote)
    end += quote === '"' && text[end] === '\\' ? 2 : 1
  if (end >= text.length) return null
  const line = text.indexOf('\n', end)
  // More than a comment after it, so the quotes are a part of the value.
  if (!/^\s*(?:#.*)?$/.test(text.slice(end + 1, line < 0 ? text.length : line))) return null
  const inside = text.slice(start + 1, end)
  const value =
    quote === '"'
      ? inside.replace(/\\([nrt"\\$])/g, (_, sign: string) => ESCAPED[sign] ?? sign)
      : inside
  return { value, end }
}

/** The rows of a list, and the numbers of the lines that are none. */
export function readList(list: string): { rows: KeyValue[]; skipped: number[] } {
  const text = list.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n')
  const json = /^\s*[[{]/.test(text) ? fromJson(text) : null
  if (json) return { rows: json, skipped: [] }

  const rows: KeyValue[] = []
  const skipped: number[] = []
  let number = 1
  for (let at = 0; at < text.length; number++) {
    const next = text.indexOf('\n', at)
    let end = next < 0 ? text.length : next
    const line = text.slice(at, end)
    const setting = /^\s*(?:export\s+)?([^\s=:#"'`]+)\s*=/.exec(line)
    // Of a header the quotes and the signs belong to the value.
    const header = /^\s*(:?[^\s:=#"'{}[\]]+)\s*:(?:\s(.*))?$/.exec(line)
    if (setting?.[1]) {
      const raw = line.slice(setting[0].length)
      const inQuotes = quoted(text, at + setting[0].length + (raw.length - raw.trimStart().length))
      rows.push({ name: setting[1], value: inQuotes?.value ?? raw.replace(/\s#.*$/, '').trim() })
      if (inQuotes) {
        number += text.slice(at, inQuotes.end).split('\n').length - 1
        const after = text.indexOf('\n', inQuotes.end)
        end = after < 0 ? text.length : after
      }
    } else if (header?.[1]) {
      rows.push({ name: header[1], value: header[2]?.trim() ?? '' })
    } else if (line.trim() && !line.trimStart().startsWith('#')) {
      skipped.push(number)
    }
    at = end + 1
  }
  return { rows, skipped }
}

/**
 * Reads a list of settings, as it is pasted into a `KeyValueField`: lines such as `NAME=value`,
 * with quotes, comments and `export`, or `Name: value`, or JSON. Other lines are left out.
 */
export const readKeyValues = (text: string): KeyValue[] => readList(text).rows
