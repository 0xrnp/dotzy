import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Menubar } from '.'

function MenubarDemo() {
  const [last, setLast] = useState('nothing yet')
  const pick = (name: string) => () => setLast(name)
  return (
    <>
      <Menubar
        menus={[
          {
            label: 'File',
            items: [
              { label: 'New', onSelect: pick('new'), shortcut: 'N' },
              { label: 'Open', onSelect: pick('open') },
              {
                label: 'Export as',
                items: [
                  { label: 'CSV', onSelect: pick('export CSV') },
                  { label: 'JSON', onSelect: pick('export JSON') },
                ],
              },
              { separator: true },
              { label: 'Delete', onSelect: pick('delete'), danger: true },
            ],
          },
          {
            label: 'Edit',
            items: [
              { label: 'Undo', onSelect: pick('undo') },
              { label: 'Redo', onSelect: pick('redo'), disabled: true },
            ],
          },
          { label: 'View', items: [] },
          { label: 'Admin', items: [], disabled: true },
        ]}
      />
      <p>picked: {last}</p>
    </>
  )
}

export default {
  title: 'Menubar',
  order: 65,
  note: 'A row of menus, as in a desktop app. Arrows move along it and into each menu.',
  code: '<Menubar menus={[{ label: "File", items: [{ label: "New", onSelect }] }]} />',
  Demo: MenubarDemo,
} satisfies Demo
