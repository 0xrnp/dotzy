import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Form } from '../form'
import type { TreeItem } from '../tree'
import { fewestNodes, TreePicker } from '.'

const FOLDERS: TreeItem[] = [
  {
    id: 'photos',
    label: 'Photos',
    children: [
      { id: 'photos/coast', label: 'Coast walk' },
      { id: 'photos/garden', label: 'Garden through the year' },
      { id: 'photos/cache', label: 'Previews, made again when needed', disabled: true },
    ],
  },
  {
    id: 'papers',
    label: 'Papers',
    children: [
      {
        id: 'papers/house',
        label: 'House',
        children: [
          { id: 'papers/house/lease', label: 'Lease' },
          { id: 'papers/house/meter', label: 'Meter readings' },
        ],
      },
      { id: 'papers/recipes', label: 'Recipes' },
    ],
  },
  { id: 'archive', label: 'Archive on the old disk', lazy: true },
  { id: 'music', label: 'Music' },
]
const CATALOGUE: TreeItem[] = Array.from({ length: 50 }, (_, i) => ({
  id: `shelf-${i + 1}`,
  label: `Shelf ${i + 1}`,
  children: Array.from({ length: 99 }, (_, j) => ({
    id: `shelf-${i + 1}/${j + 1}`,
    label: `Part ${i + 1}.${j + 1}`,
  })),
}))
const wait = (time: number) => new Promise<void>((done) => setTimeout(done, time))

function TreePickerDemo() {
  const [folders, setFolders] = useState<readonly string[]>(['photos/coast', 'papers/house'])
  const asked = useRef(false)
  const load = async (): Promise<TreeItem[]> => {
    await wait(900)
    // The old disk needs a moment to wake up.
    if (!asked.current) {
      asked.current = true
      throw new Error('The disk did not answer')
    }
    return ['Letters', 'Scans', 'Slides'].map((label) => ({ id: `archive/${label}`, label }))
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 28, width: '100%' }}>
      <Form
        onSubmit={() => wait(700)}
        submitLabel="Back up"
        busyLabel="Planning"
        doneLabel="Planned"
      >
        <TreePicker
          label="Folders to back up"
          name="folders"
          items={FOLDERS}
          value={folders}
          onValueChange={setFolders}
          defaultExpanded={['photos', 'papers']}
          loadChildren={load}
          onLoadError={() => {}}
          required
        />
        <code style={{ overflowWrap: 'anywhere' }}>
          {fewestNodes(FOLDERS, folders).join(', ') || 'nothing'}
        </code>
      </Form>
      <TreePicker
        label="Parts to count, out of 5,000"
        items={CATALOGUE}
        defaultValue={['shelf-2', 'shelf-3/7']}
        defaultExpanded={['shelf-3']}
        height={260}
      />
    </div>
  )
}

export default {
  title: 'TreePicker',
  order: 19.2,
  note: 'Several things out of a tree. A parent is checked when everything in it is, and mixed when some is.',
  code: '<TreePicker label="Folders to back up" items={folders} value={chosen} onValueChange={setChosen} />',
  Demo: TreePickerDemo,
} satisfies Demo
