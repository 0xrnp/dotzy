import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { NumberField } from '../number-field'
import { VirtualList, type VirtualListHandle } from '.'

interface Note {
  id: number
  from: string
  text: string
}

const people = ['Asha', 'Bram', 'Chidi', 'Dagny', 'Eskil', 'Farah']
const said = [
  'The kettle is on.',
  'Who has the key to the shed? It was on the hook this morning, and now there is only the hook.',
  'Done.',
  'I moved the meeting to Thursday, because half of us are at the harbour on Wednesday and the other half would only talk about boats.',
  'Can someone water the lemon tree while I am away? Twice a week is enough. It sulks when it gets more, and it drops its leaves when it gets less, so please do not ask it what it wants.',
  'Rain again.',
  'Found the key. It was in the lemon tree.',
]
const pick = <T,>(from: readonly T[], n: number) => from.slice(n % from.length)[0]

const note = (id: number): Note => ({
  id,
  from: pick(people, Math.abs(id * 7919) % 101) ?? '',
  text: pick(said, Math.abs(id * 104_729) % 97) ?? '',
})
const all = Array.from({ length: 100_000 }, (_, i) => note(i + 1))

const PAGE = 20
const pause = () => new Promise((done) => setTimeout(done, 900))

/** Comes from somewhere slow, a page at a time, and the second page fails once. */
function Loaded() {
  const [notes, setNotes] = useState<readonly Note[]>(all.slice(0, PAGE))
  const failed = useRef(false)
  const load = async () => {
    await pause()
    if (notes.length === PAGE * 2 && !failed.current) {
      failed.current = true
      throw new Error('offline')
    }
    setNotes(all.slice(0, notes.length + PAGE))
  }
  return (
    <VirtualList
      label="notes from a server"
      height={240}
      items={notes}
      itemKey={({ id }) => id}
      renderItem={({ id, text }) => `${id}. ${text}`}
      onEndReached={notes.length < PAGE * 5 ? load : undefined}
    />
  )
}

function VirtualListDemo() {
  const list = useRef<VirtualListHandle>(null)
  const [notes, setNotes] = useState<readonly Note[]>(all)
  const [goal, setGoal] = useState<number | null>(50_000)
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <VirtualList
        ref={list}
        label="notes"
        items={notes}
        itemKey={({ id }) => id}
        searchBy={({ id, from, text }) => `${id.toLocaleString('en-GB')} ${from} ${text}`}
        renderItem={({ id, from, text }) => (
          <>
            <strong>{from}</strong>{' '}
            <span style={{ color: 'var(--dz-quiet)' }}>{id.toLocaleString('en-GB')}</span>
            <br />
            {text}
          </>
        )}
      />
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '8px 24px',
          alignItems: 'end',
          marginTop: 16,
        }}
      >
        <div style={{ width: 200 }}>
          <NumberField
            label="row"
            value={goal}
            min={1}
            max={notes.length}
            onValueChange={setGoal}
          />
        </div>
        {/* As high as the line under a field that is kept for errors. */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 24px', marginBottom: '1.55em' }}>
          <Button onClick={() => list.current?.scrollTo((goal ?? 1) - 1, 'center')}>
            go there
          </Button>
          <Button
            variant="quiet"
            onClick={() =>
              setNotes((now) => {
                const first = now[0]?.id ?? 1
                return [...Array.from({ length: 10 }, (_, i) => note(first - 10 + i)), ...now]
              })
            }
          >
            add 10 above
          </Button>
        </div>
      </div>
      <p>Below, more notes are loaded when the end comes near.</p>
      <Loaded />
    </div>
  )
}

export default {
  title: 'VirtualList',
  order: 36,
  note: '100,000 rows of any height. Only what is in view is on the page, and yet finding, Tab and screen readers work as if all of it were. It can load more when the end comes near.',
  code: '<VirtualList label="notes" items={notes} itemKey={(note) => note.id} renderItem={(note) => note.text} />',
  Demo: VirtualListDemo,
} satisfies Demo
