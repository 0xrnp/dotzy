import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Menu } from '.'

function MenuDemo() {
  const [last, setLast] = useState('nothing yet')
  const pick = (name: string) => () => setLast(name)
  const [hidden, setHidden] = useState(false)
  const [sizes, setSizes] = useState(true)
  const [sort, setSort] = useState('name')
  return (
    <>
      <Menu
        trigger={<Button>service actions</Button>}
        items={[
          { label: 'Restart', onSelect: pick('restart'), shortcut: 'R' },
          { label: 'Rename', onSelect: pick('rename'), shortcut: 'F2' },
          {
            label: 'Move to',
            items: [
              { label: 'Mumbai', onSelect: pick('move to Mumbai') },
              { label: 'Singapore', onSelect: pick('move to Singapore') },
              { separator: true },
              { label: 'Frankfurt', onSelect: pick('move to Frankfurt'), disabled: true },
            ],
          },
          { label: 'Roll back', onSelect: pick('roll back'), disabled: true },
          { separator: true },
          { label: 'Delete', onSelect: pick('delete'), danger: true },
        ]}
      />
      <Menu
        trigger={<Button>view</Button>}
        items={[
          { label: 'Show hidden files', checked: hidden, onCheckedChange: setHidden },
          { label: 'Show sizes', checked: sizes, onCheckedChange: setSizes },
          { separator: true },
          {
            label: 'Sort by',
            value: sort,
            onValueChange: setSort,
            options: [
              { value: 'name', label: 'Name' },
              { value: 'date', label: 'Last change' },
              { value: 'size', label: 'Size', disabled: !sizes },
            ],
          },
          { separator: true },
          { label: 'Refresh', onSelect: pick('refresh'), shortcut: 'F5' },
        ]}
      />
      <Menu trigger={<Button variant="quiet">empty menu</Button>} items={[]} />
      <p>
        picked: {last}, sorted by {sort}, hidden files {hidden ? 'shown' : 'not shown'}
      </p>
    </>
  )
}

export default {
  title: 'Menu',
  order: 23,
  note: 'Actions behind one button, with arrows, typing and one level of submenu. Things to turn on, and a choice of one, keep it open.',
  code: '<Menu trigger={<Button>actions</Button>} items={[{ label: "Restart", onSelect }]} />',
  Demo: MenuDemo,
} satisfies Demo
