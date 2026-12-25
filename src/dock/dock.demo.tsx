import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Dock, type DockItem } from '.'

/** Lines on a grid of 24, in the colour of the text. */
const sign = (path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d={path} />
  </svg>
)

const rooms = [
  { id: 'letters', label: 'Letters', icon: sign('M3 6h18v12H3zm0 0 9 7 9-7'), badge: 3 },
  { id: 'calendar', label: 'Calendar', icon: sign('M4 6h16v14H4zm0 5h16M8 3v5m8-5v5') },
  { id: 'notes', label: 'Notes', icon: sign('M6 3h9l4 4v14H6zm3 8h7m-7 4h7') },
  {
    id: 'radio',
    label: 'Night radio',
    icon: sign('M4 9h16v11H4zm3 0 9-5M8 14.5h.01M13 13h4m-4 3h4'),
  },
  { id: 'map', label: 'Map', icon: sign('m3 6 6-2 6 2 6-2v14l-6 2-6-2-6 2zm6-2v14m6-12v14') },
  {
    id: 'vault',
    label: 'Vault, only on the computer at home',
    icon: sign('M5 11h14v10H5zm3 0V7a4 4 0 0 1 8 0v4'),
    disabled: true,
  },
]

function DockDemo() {
  const [open, setOpen] = useState(['letters'])
  const [busy, setBusy] = useState<string>()
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const press = (id: string) => {
    if (open.includes(id)) return setOpen(open.filter((one) => one !== id))
    clearTimeout(timer.current)
    setBusy(id)
    timer.current = setTimeout(() => {
      setBusy(undefined)
      setOpen((all) => [...all, id])
    }, 900)
  }
  const items: DockItem[] = rooms.map((room) => ({
    ...room,
    open: open.includes(room.id),
    busy: busy === room.id,
    onPress: () => press(room.id),
  }))
  return (
    <div style={{ width: '100%', paddingTop: 56 }}>
      <Dock label="Rooms" items={items} />
    </div>
  )
}

export default {
  title: 'Dock',
  order: 66.5,
  note: 'Swells under the pointer like a lens. Slide a finger along it and let go, or use the arrow keys. A lit wire is under what is open.',
  code: "<Dock label=\"Rooms\" items={[{ id: 'letters', label: 'Letters', icon: <Letter />, open: true, onPress: show }]} />",
  Demo: DockDemo,
} satisfies Demo
