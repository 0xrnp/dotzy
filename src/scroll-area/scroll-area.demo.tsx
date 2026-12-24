import type { Demo } from '../../site/demo'
import { ScrollArea } from '.'

const lines = Array.from({ length: 24 }, (_, i) => `build step ${i + 1} passed`)

function ScrollAreaDemo() {
  return (
    <>
      <ScrollArea label="build log" style={{ height: 160 }}>
        {lines.map((line) => (
          <div key={line}>{line}</div>
        ))}
      </ScrollArea>
      <ScrollArea label="release tags">
        <div style={{ whiteSpace: 'nowrap', paddingBottom: 12 }}>
          {Array.from({ length: 30 }, (_, i) => `v1.${i}`).join('  ·  ')}
        </div>
      </ScrollArea>
      <ScrollArea label="short note" style={{ maxHeight: 160 }}>
        Everything here fits, so there is no bar and no fade.
      </ScrollArea>
    </>
  )
}

export default {
  title: 'ScrollArea',
  order: 80,
  note: 'Thin bars, and a faded edge only where there is more to see.',
  code: '<ScrollArea label="build log" style={{ height: 160 }}>…</ScrollArea>',
  Demo: ScrollAreaDemo,
} satisfies Demo
