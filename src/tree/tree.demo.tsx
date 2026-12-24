import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Checkbox } from '../checkbox'
import { Tree, type TreeItem } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const file = (id: string): TreeItem => ({ id, label: id.split('/').at(-1) ?? id })

const project: TreeItem[] = [
  {
    id: 'src',
    label: 'src',
    children: [
      {
        id: 'src/engine',
        label: 'engine',
        children: [
          {
            id: 'src/engine/painters',
            label: 'painters',
            children: [
              file('src/engine/painters/shared.ts'),
              file('src/engine/painters/stipple.ts'),
            ],
          },
          file('src/engine/board.ts'),
          file('src/engine/wire.ts'),
        ],
      },
      { id: 'src/look', label: 'look', children: [file('src/look/look.ts')] },
      file('src/index.ts'),
      { ...file('src/a-file-with-a-name-so-long-that-it-has-to-wrap.ts'), disabled: true },
    ],
  },
  { id: 'packages', label: 'packages, on a server', lazy: true },
  { id: 'archive', label: 'archive, which fails once', lazy: true },
  file('package.json'),
]

const many: TreeItem[] = Array.from({ length: 40 }, (_, i) => ({
  id: `folder ${i}`,
  label: `folder ${i + 1}`,
  children: Array.from({ length: 49 }, (__, k) => file(`folder ${i}/file ${k + 1}`)),
}))

const failedOnce = new Set<string>()
async function load(item: TreeItem): Promise<TreeItem[]> {
  await wait(1400)
  if (item.id === 'archive' && !failedOnce.has(item.id)) {
    failedOnce.add(item.id)
    throw new Error('The disk did not answer')
  }
  return ['core', 'site', 'tools'].map((name) => ({ id: `${item.id}/${name}`, label: name }))
}

function TreeDemo() {
  const [big, setBig] = useState(false)
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <Checkbox checked={big} onCheckedChange={setBig}>
        2000 items, all open
      </Checkbox>
      <div style={{ maxHeight: 440, overflowY: 'auto' }}>
        {big ? (
          <Tree
            key="big"
            label="folders"
            items={many}
            defaultExpanded={many.map(({ id }) => id)}
            defaultSelected="folder 0/file 3"
          />
        ) : (
          <Tree
            label="files"
            items={project}
            defaultExpanded={['src', 'src/engine', 'src/engine/painters']}
            defaultSelected="src/engine/painters/stipple.ts"
            loadChildren={load}
            onLoadError={() => {}}
          />
        )}
      </div>
    </div>
  )
}

export default {
  title: 'Tree',
  order: 93,
  note: 'Wires join parents to children. The way to the selected item is lit.',
  code: '<Tree label="files" items={files} loadChildren={load} onSelect={open} />',
  Demo: TreeDemo,
} satisfies Demo
