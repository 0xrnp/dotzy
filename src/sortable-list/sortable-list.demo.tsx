import type { Demo } from '../../site/demo'
import { SortableList } from '.'

const steps = [
  { id: 'rinse', title: 'Rinse the lentils', note: 'Until the water runs clear.' },
  { id: 'onion', title: 'Fry the onion', note: 'Low heat. It should be sweet and not brown.' },
  {
    id: 'spice',
    title: 'Toast the spices',
    note: 'Cumin first, then mustard seeds, and turmeric at the very end because it burns before you can say its name.',
  },
  { id: 'simmer', title: 'Simmer', note: '25 minutes.' },
  { id: 'lemon', title: 'Squeeze a lemon over it', note: 'Never while it is on the fire.' },
]

function SortableListDemo() {
  return (
    <SortableList
      label="recipe"
      defaultValue={steps}
      itemKey={({ id }) => id}
      itemLabel={({ title }) => title}
      renderItem={({ title, note }) => (
        <>
          <strong>{title}</strong>
          <br />
          <span style={{ color: 'var(--dz-quiet)' }}>{note}</span>
        </>
      )}
    />
  )
}

export default {
  title: 'SortableList',
  order: 36.1,
  note: 'Rows to put in order. Drag the dots with a mouse or a finger, or press them and use the arrow keys. Escape puts a row back.',
  code: '<SortableList label="recipe" defaultValue={steps} itemKey={(step) => step.id} itemLabel={(step) => step.title} />',
  Demo: SortableListDemo,
} satisfies Demo
