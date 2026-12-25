import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Kanban, type KanbanColumn } from '.'

const columns: KanbanColumn[] = [
  { key: 'in', title: 'Came in' },
  { key: 'bench', title: 'On the bench', limit: 2 },
  { key: 'parts', title: 'Waiting for parts' },
  { key: 'ready', title: 'Ready', color: 'good' },
]
const jobs = {
  in: [
    { id: 'accordion', name: 'Accordion', note: 'Wheezes on every F. Belongs to Odd.' },
    { id: 'kettle', name: 'Copper kettle', note: 'The handle is loose.' },
    { id: 'radio', name: 'Kitchen radio', note: 'Only plays the weather.' },
  ],
  bench: [
    { id: 'clock', name: 'Cuckoo clock', note: 'The bird is shy and stays inside.' },
    { id: 'bike', name: 'Blue bicycle', note: 'New chain, old bell.' },
  ],
  parts: [{ id: 'lamp', name: 'Reading lamp', note: 'A switch from Ume & Sons is on its way.' }],
  ready: [],
}

/** Stands in for your server. The radio is not paid for, so it cannot be ready. */
const save = (id: string, column: string) =>
  new Promise<void>((done, fail) => {
    setTimeout(
      () => (id === 'radio' && column === 'ready' ? fail(new Error('not paid')) : done()),
      900,
    )
  })

function KanbanDemo() {
  const [trouble, setTrouble] = useState('')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <Kanban
        label="repairs"
        columns={columns}
        defaultValue={jobs}
        itemKey={({ id }) => id}
        itemLabel={({ name }) => name}
        renderItem={({ name, note }) => (
          <>
            <strong>{name}</strong>
            <br />
            <span style={{ color: 'var(--dw-quiet)', fontSize: '0.875em' }}>{note}</span>
          </>
        )}
        onMove={({ id }, { to }) => {
          setTrouble('')
          return save(id, to.column)
        }}
        onMoveError={(_, { name }) => setTrouble(`${name} is not paid for yet, so it went back.`)}
      />
      <p style={{ minHeight: '1.5em', margin: 0, color: 'var(--dw-quiet)' }}>{trouble}</p>
    </div>
  )
}

export default {
  title: 'Kanban',
  order: 36.2,
  wide: true,
  note: 'Cards in columns, moved by hand or with the arrow keys. A full column takes no more. A move that cannot be saved goes back: try to make the radio ready.',
  code: '<Kanban label="repairs" columns={columns} defaultValue={jobs} itemKey={(job) => job.id} itemLabel={(job) => job.name} onMove={save} />',
  Demo: KanbanDemo,
} satisfies Demo
