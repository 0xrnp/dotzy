import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { matchesShortcut, ShortcutField } from '.'

const ACTIONS = { search: 'Search', note: 'New note', focus: 'Focus mode' }
type Action = keyof typeof ACTIONS
const NAMES = Object.keys(ACTIONS) as Action[]

function ShortcutFieldDemo() {
  const [keys, setKeys] = useState<Record<Action, string | null>>({
    search: 'Mod+Shift+K',
    note: 'Alt+N',
    focus: null,
  })
  const [last, setLast] = useState<Action>()
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      const action = NAMES.find((name) => matchesShortcut(event, keys[name]))
      if (!action) return
      event.preventDefault()
      setLast(action)
    }
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [keys])

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
      {NAMES.map((name) => (
        <ShortcutField
          key={name}
          label={ACTIONS[name]}
          value={keys[name]}
          onValueChange={(next) => setKeys((all) => ({ ...all, [name]: next }))}
          taken={Object.fromEntries(
            NAMES.flatMap((other) => {
              const used = keys[other]
              return other !== name && used ? [[used, ACTIONS[other]]] : []
            }),
          )}
          clearable
        />
      ))}
      <ShortcutField label="Quick save" defaultValue="Mod+S" disabled />
      <output>{last ? `${ACTIONS[last]} was pressed` : 'Now press one of them.'}</output>
    </div>
  )
}

export default {
  title: 'ShortcutField',
  order: 52.9,
  note: 'People press the keys they want. It knows which are used elsewhere, on every keyboard.',
  code: `<ShortcutField label="Search" taken={{ 'Mod+N': 'New note' }} onValueChange={setKeys} />`,
  Demo: ShortcutFieldDemo,
} satisfies Demo
