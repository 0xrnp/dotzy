import { useMemo, useState } from 'react'
import type { Demo } from '../../site/demo'
import { WireGraph, type WireGraphLink } from '../wire-graph'
import { CodeField, type CodePiece } from '.'

const START = `browse needs catalog
browse can lose search
buy needs catalog, checkout
checkout needs payments, orders-db
checkout can lose email
catalog needs products-db or products-replica
search needs products-db`

const NAME = /^[\w.-]+$/

/** "a needs b, c or d" and "a can lose e". */
function parse(text: string): { links: WireGraphLink[] } | { message: string; line: number } {
  const links: WireGraphLink[] = []
  for (const [i, raw] of text.split('\n').entries()) {
    const line = raw.trim()
    if (!line) continue
    const [, to, verb, list] = line.match(/^([\w.-]+)\s+(needs|can lose)\s+(.+)$/) ?? []
    if (!to || !list) return { line: i + 1, message: 'write "a needs b" or "a can lose b".' }
    for (const group of list.split(',')) {
      const parts = group.trim().split(/\s+or\s+/)
      if (parts.some((part) => !NAME.test(part)))
        return { line: i + 1, message: 'separate names with a comma or "or".' }
      if (parts.includes(to)) return { line: i + 1, message: `${to} cannot depend on itself.` }
      const needs = verb === 'can lose' ? 'optional' : parts.length > 1 ? 'any' : 'all'
      links.push(...parts.map((from): WireGraphLink => ({ from, to, needs, signal: 'live' })))
    }
  }
  return { links }
}

const highlight = (text: string): CodePiece[] =>
  text
    .split(/(\bneeds\b|\bcan lose\b|\bor\b|,)/)
    .map((piece, i) => ({ text: piece, kind: i % 2 === 1 ? 'quiet' : 'plain' }))

function CodeFieldDemo() {
  const [text, setText] = useState(START)
  const result = useMemo(() => parse(text), [text])
  const [links, setLinks] = useState<WireGraphLink[]>([])
  // Keeps the last drawing while a line is half written.
  if ('links' in result && links !== result.links) setLinks(result.links)
  const names = [...new Set(links.flatMap(({ from, to }) => [from, to]))]
  return (
    <div style={{ width: '100%' }}>
      <CodeField
        label="What the shop needs"
        description="One sentence per line. The drawing follows as you type."
        value={text}
        onValueChange={setText}
        highlight={highlight}
        error={'links' in result ? undefined : result}
      />
      <WireGraph
        label="The same as a drawing"
        nodes={names.map((id) => ({ id, label: id }))}
        links={links}
      />
    </div>
  )
}

export default {
  title: 'CodeField',
  order: 41,
  note: 'A text area with highlighting. It marks the line with the mistake and says what to do.',
  code: '<CodeField label="system" highlight={highlight} error={{ line: 2, message: "write a needs b" }} />',
  wide: true,
  Demo: CodeFieldDemo,
} satisfies Demo
