import type { Demo } from '../../site/demo'
import { CodeBlock } from '../code-block'
import { Figure } from '../figure'
import { highlightCode } from '../highlight'
import { Definition, SideNote } from '../side-note'
import { Article } from '.'

const order = `await db.log.appendFile(record)
await db.log.sync()
db.data.set(key, value)`

function ArticleDemo() {
  return (
    <Article
      contents
      headingLevel={3}
      title="Write it down before you do it"
      summary="How a write ahead log lets a database lose power and keep its promises."
      date="2026-11-02"
      updated="2026-12-20"
      readingTime={4}
      tags={['databases', 'durability']}
    >
      <p>
        A database says "saved" and the power goes out a millisecond later. Whether the change is
        still there depends on one rule about order.
        <SideNote>
          Atomicity uses the same log. This note follows durability only, to stay short.
        </SideNote>
      </p>
      <h3>The problem</h3>
      <p>
        Changing data in place takes several writes. A crash between two of them leaves a page that
        is neither the old one nor the new one. Writes also wait in memory:{' '}
        <Definition meaning="A call that returns once the file's data is on stable storage, as far as the system and the drive can tell.">
          fsync
        </Definition>{' '}
        is how a program asks for them to reach the disk.
      </p>
      <h3>The rule</h3>
      <p>
        Append a description of the change to a log, sync the log, and only then change the data.
        <SideNote>
          Real logs also store a length and a checksum with each record, so a damaged one is
          noticed.
        </SideNote>{' '}
        The data pages can be written much later, whenever it is cheap.
      </p>
      <CodeBlock
        filename="wal.ts"
        language="ts"
        code={order}
        highlight={(code) => highlightCode(code, 'ts')}
        highlightLines={[2]}
      />
      <Figure width="wide" caption="The two paths of one change. The log is synced first.">
        <svg
          viewBox="0 0 640 130"
          role="img"
          aria-label="A change goes to the log on disk first, then to the table in memory."
          style={{ width: '100%', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 }}
        >
          <path d="M20 45h130v40H20zM255 10h150v40H255zM255 80h150v40H255zM490 80h130v40H490z" />
          <path d="M150 55C200 55 205 30 255 30M150 75c50 0 55 25 105 25M405 100h85" />
          <g style={{ fill: 'currentColor', stroke: 'none', textAnchor: 'middle' }}>
            <text x="85" y="70">
              change
            </text>
            <text x="330" y="35">
              1. log, synced
            </text>
            <text x="330" y="105">
              2. memory
            </text>
            <text x="555" y="105">
              data, later
            </text>
          </g>
        </svg>
      </Figure>
      <h3>After a crash</h3>
      <p>
        Recovery reads the log from the last point where the data was known to be complete, and
        applies every whole record again. A half written record at the end was never confirmed to
        anyone, so it is thrown away.
      </p>
      <h3>What it costs</h3>
      <p>
        Every commit waits for a sync. Databases share that wait between commits that arrive
        together, which is called group commit. The log also grows until a checkpoint writes the
        data out and lets the old part go.
      </p>
    </Article>
  )
}

export default {
  title: 'Article',
  order: 121,
  wide: true,
  note: 'A measured column with side notes in the margin, and Contents that follows the reader.',
  code: '<Article title="…" date="2026-11-02" contents>{mdx}</Article>',
  Demo: ArticleDemo,
} satisfies Demo
