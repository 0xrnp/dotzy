import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import type { DotMapRoute } from '../dot-map'
import type { Signal } from '../engine'
import { DotGlobe, type DotGlobePlace } from '.'

const harbours: DotGlobePlace[] = [
  { id: 'par', label: 'Paradip', at: [20.3, 86.7] },
  { id: 'lis', label: 'Lisbon', at: [38.7, -9.1] },
  { id: 'mba', label: 'Mombasa', at: [-4, 39.7] },
  { id: 'osa', label: 'Osaka', at: [34.7, 135.5] },
  { id: 'fre', label: 'Fremantle', at: [-32.1, 115.7] },
  { id: 'hal', label: 'Halifax', at: [44.6, -63.6] },
  { id: 'san', label: 'Santos', at: [-24, -46.3] },
  { id: 'lim', label: 'Callao', at: [-12, -77.1] },
  { id: 'akl', label: 'Auckland', at: [-36.8, 174.8] },
]
const ways: DotMapRoute[] = [
  { from: 'par', to: 'mba' },
  { from: 'par', to: 'osa' },
  { from: 'fre', to: 'par' },
  { from: 'mba', to: 'lis' },
  { from: 'lis', to: 'hal' },
  { from: 'lis', to: 'san' },
  { from: 'hal', to: 'lim' },
  { from: 'osa', to: 'akl' },
  { from: 'akl', to: 'lim' },
]

function DotGlobeDemo() {
  const [storm, setStorm] = useState(false)
  const [focus, setFocus] = useState<string>()
  const chosen = harbours.find(({ id }) => id === focus)
  const signalOf = ({ from, to }: DotMapRoute): Signal =>
    storm && (from === 'mba' || to === 'mba') ? 'failed' : 'live'
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '24px 56px',
        width: '100%',
      }}
    >
      <div style={{ flex: '1 1 300px' }}>
        <h3 style={{ margin: 0, fontSize: 'clamp(28px, 4vw, 46px)', lineHeight: 1.12 }}>
          Nine harbours, one timetable
        </h3>
        <p style={{ maxWidth: '30em', margin: '16px 0 24px', color: 'var(--dz-quiet)' }}>
          Sail cargo that leaves when it says so. Turn the world, and press a harbour to go there.
        </p>
        <p role="status" style={{ margin: '0 0 24px' }}>
          {storm ? 'Storm at Mombasa: two routes wait.' : 'All nine routes are sailing.'}
          {chosen ? ` You are at ${chosen.label}.` : ''}
        </p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
          <Button onClick={() => setStorm(!storm)}>
            {storm ? 'Let the storm pass' : 'Send a storm'}
          </Button>
          <Button variant="quiet" disabled={!focus} onClick={() => setFocus(undefined)}>
            Let it turn
          </Button>
        </div>
      </div>
      <DotGlobe
        label="Nine harbours and the routes between them"
        places={harbours.map((harbour) => ({
          ...harbour,
          signal: storm && harbour.id === 'mba' ? 'failed' : 'live',
        }))}
        routes={ways.map((way) => ({ ...way, signal: signalOf(way) }))}
        focus={focus}
        onPlacePress={setFocus}
        style={{ flex: '1 1 min(100%, 440px)' }}
      />
    </div>
  )
}

export default {
  title: 'DotGlobe',
  order: 142.5,
  wide: true,
  note: 'The world as a ball of dots. It turns by itself, by hand and with the arrow keys. What works flows over the ground, and names hide with their places behind the horizon.',
  code: "<DotGlobe label=\"offices\" places={[{ id: 'bbi', label: 'Bhubaneswar', at: [20.3, 85.8] }]} routes={[{ from: 'bbi', to: 'lis', signal: 'live' }]} />",
  Demo: DotGlobeDemo,
} satisfies Demo
