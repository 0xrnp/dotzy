import { useMemo, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Command, type CommandItem } from '.'

function CommandDemo() {
  const [open, setOpen] = useState(false)
  const [big, setBig] = useState(false)
  const [ran, setRan] = useState('nothing yet')
  const items = useMemo<CommandItem[]>(() => {
    const say = (what: string) => () => setRan(what)
    const basics: CommandItem[] = [
      { id: 'new', label: 'New project', group: 'Projects', shortcut: 'N', onSelect: say('new') },
      { id: 'open', label: 'Open project', group: 'Projects', onSelect: say('open') },
      {
        id: 'delete',
        label: 'Delete project',
        group: 'Projects',
        disabled: true,
        onSelect: say('delete'),
      },
      {
        id: 'theme',
        label: 'Change theme',
        group: 'Settings',
        keywords: ['dark', 'light', 'colour'],
        onSelect: say('theme'),
      },
      {
        id: 'long',
        label:
          'Export every record from the last financial year as a spreadsheet and send it to me',
        group: 'Settings',
        onSelect: say('export'),
      },
      { id: 'cafe', label: 'Café hours', keywords: ['coffee'], onSelect: say('café hours') },
    ]
    if (!big) return basics
    const many = Array.from({ length: 500 }, (_, i) => ({
      id: `row-${i}`,
      label: `Record ${i + 1}`,
      group: 'Records',
      onSelect: say(`record ${i + 1}`),
    }))
    return [...basics, ...many]
  }, [big])

  return (
    <>
      <Button
        onClick={() => {
          setBig(false)
          setOpen(true)
        }}
      >
        open commands
      </Button>
      <Button
        variant="quiet"
        onClick={() => {
          setBig(true)
          setOpen(true)
        }}
      >
        with 500 more
      </Button>
      <span>last run: {ran}</span>
      <Command items={items} open={open} onOpenChange={setOpen} hotkey="mod+k" />
    </>
  )
}

export default {
  title: 'Command',
  order: 50,
  note: 'Type to find, arrows to move, Enter to run. Try Cmd K, or Ctrl K.',
  code: '<Command hotkey="mod+k" items={[{ id: "new", label: "New project", onSelect }]} />',
  Demo: CommandDemo,
} satisfies Demo
