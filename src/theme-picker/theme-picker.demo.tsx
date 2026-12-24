import type { Demo } from '../../site/demo'
import { useLook, Wirework } from '../look/provider'
import { WireGraph } from '../wire-graph'
import { ThemePicker, useSavedTheme } from '.'

function ThemePickerDemo() {
  const { look, motion } = useLook()
  const saved = useSavedTheme({
    defaults: { theme: 'petrol', mode: 'dark' },
    storageKey: 'wirework-demo-theme',
  })
  return (
    <Wirework
      {...saved.provider}
      look={look}
      motion={motion}
      style={{ width: '100%', padding: '16px 24px 0' }}
    >
      <ThemePicker {...saved.picker} />
      <WireGraph
        label="A page with colours of its own"
        nodes={[
          { id: 'arrows', label: 'arrows', signal: 'live' },
          { id: 'escape', label: 'escape', signal: 'strained', note: 'goes back' },
          { id: 'theme', label: 'your theme', signal: 'live' },
        ]}
        links={[
          { from: 'arrows', to: 'theme', needs: 'any', signal: 'live' },
          { from: 'escape', to: 'theme', needs: 'any', signal: 'strained' },
        ]}
      />
    </Wirework>
  )
}

export default {
  title: 'ThemePicker',
  order: 130,
  note: 'Arrow keys show each theme as you move. Escape goes back, anything else keeps it. The choice is still there after a reload and in other tabs.',
  code: `const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
<Wirework {...saved.provider}><ThemePicker {...saved.picker} /></Wirework>`,
  Demo: ThemePickerDemo,
} satisfies Demo
