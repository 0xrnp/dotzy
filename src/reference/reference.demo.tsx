import type { Demo } from '../../site/demo'
import { Cite, References, type Source } from '.'

const sources: Source[] = [
  {
    id: 'notes',
    title: 'Logging before writing (a made up source for this demo)',
    authors: ['A. Example', 'B. Placeholder'],
    year: 2025,
    venue: 'Demo Notes',
    note: 'Not a real publication. It stands where yours would.',
  },
  {
    id: 'group',
    title: 'Sharing one sync between many commits (also made up)',
    authors: 'C. Sample',
    year: 2024,
  },
]

function ReferenceDemo() {
  return (
    <div
      style={{ width: '100%', minWidth: 0, maxWidth: '42rem', fontFamily: 'var(--dw-font-prose)' }}
    >
      <References sources={sources} headingLevel={3}>
        <p>
          The rule is to make the log durable before the data changes <Cite id="notes" />. Commits
          that arrive together can share one sync <Cite id="group" />, at the cost of a short wait{' '}
          <Cite id="notes" />.
        </p>
      </References>
      <References sources={[]} />
    </div>
  )
}

export default {
  title: 'Cite, References',
  order: 123,
  wide: true,
  note: 'Sources as data. A number with a preview in the text, a list that links back.',
  code: '<References sources={sources}>…<Cite id="notes" />…</References>',
  Demo: ReferenceDemo,
} satisfies Demo
