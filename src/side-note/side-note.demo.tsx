import type { Demo } from '../../site/demo'
import { Definition, FootnoteRef, Footnotes, SideNote } from '.'

const notes = [
  {
    id: 'dir',
    content:
      'A new file needs its directory synced as well, or the file itself can be missing after a crash.',
  },
  {
    id: 'retry',
    content:
      'When a sync fails, do not simply call it again. The data it failed to write may already be gone from memory, so stop and recover from what is on disk.',
  },
]

function SideNoteDemo() {
  return (
    <div
      style={{ width: '100%', minWidth: 0, maxWidth: '42rem', fontFamily: 'var(--dw-font-prose)' }}
    >
      <Footnotes items={notes} headingLevel={3}>
        <p>
          The log is created once
          <FootnoteRef id="dir" /> and appended to for ever after. Each append is followed by a sync
          <FootnoteRef id="retry" />, and a failed one is treated as a crash
          <FootnoteRef id="retry" />.
          <SideNote>
            Outside an article there is no margin, so this note opens where its mark is.
          </SideNote>
        </p>
        <p>
          A{' '}
          <Definition meaning="A point up to which the data files are known to hold every change, so older log records are no longer needed.">
            checkpoint
          </Definition>{' '}
          keeps recovery short.
        </p>
        <p>
          A mark with no note behind it says so: <FootnoteRef id="lost" />
        </p>
      </Footnotes>
    </div>
  )
}

export default {
  title: 'SideNote, Footnotes, Definition',
  order: 122,
  wide: true,
  note: 'Asides that stay close: in the margin or in place, at the end with a way back, or over a term.',
  code: '<SideNote>…</SideNote> <Footnotes items={notes}>…<FootnoteRef id="dir" />…</Footnotes>',
  Demo: SideNoteDemo,
} satisfies Demo
