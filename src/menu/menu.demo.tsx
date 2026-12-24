import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Menu } from '.'

function MenuDemo() {
  const [last, setLast] = useState('nothing yet')
  const pick = (name: string) => () => setLast(name)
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
      <Menu trigger={<Button variant="quiet">empty menu</Button>} items={[]} />
      <p>picked: {last}</p>
    </>
  )
}

export default {
  title: 'Menu',
  order: 23,
  note: 'Actions behind one button, with arrows, typing and one level of submenu.',
  code: '<Menu trigger={<Button>actions</Button>} items={[{ label: "Restart", onSelect }]} />',
  Demo: MenuDemo,
} satisfies Demo
