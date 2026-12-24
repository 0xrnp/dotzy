import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { WireGraph } from '../wire-graph'
import { Hero } from '.'

function HeroDemo() {
  const [cut, setCut] = useState(false)
  return (
    <div style={{ display: 'grid', gap: 72, width: '100%' }}>
      <Hero
        headingLevel={3}
        name="ines vantwater"
        tagline="Draws maps of things that are not places"
        intro="Org charts, supply chains and the inside of a lift. This person is made up, and so is the lift."
        actions={
          <>
            <Button>See the maps</Button>
            <Button variant="quiet">Write to me</Button>
          </>
        }
        signal={cut ? 'strained' : 'done'}
        live={
          <>
            <p role="status" style={{ margin: 0 }}>
              {cut ? 'The name is on its spare cable.' : 'Press the cable to cut it.'}
            </p>
            <WireGraph
              label="What feeds the name"
              nodes={[
                { id: 'cable', label: 'cable', signal: cut ? 'failed' : 'live' },
                { id: 'spare', label: 'spare', signal: 'live', disabled: true },
                {
                  id: 'name',
                  label: 'name',
                  signal: cut ? 'strained' : 'live',
                  disabled: true,
                },
              ]}
              links={[
                { from: 'cable', to: 'name', needs: 'any', signal: cut ? 'failed' : 'live' },
                { from: 'spare', to: 'name', needs: 'any', signal: 'live' },
              ]}
              onNodePress={() => setCut(!cut)}
            />
          </>
        }
      />
      <Hero
        headingLevel={3}
        name="Bartholomea Quillfeather-Ostrander"
        tagline="A long name, and nothing else to show"
      />
    </div>
  )
}

export default {
  title: 'Hero',
  order: 131,
  wide: true,
  note: 'A name made of wires, as large as fits at any width, and room for one thing that works.',
  code: '<Hero name="ines vantwater" tagline="Draws maps" intro="…" actions={<Button>…</Button>} live={<WireGraph … />} />',
  Demo: HeroDemo,
} satisfies Demo
