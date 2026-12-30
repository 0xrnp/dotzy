import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { SegmentedControl } from '../toggle'
import { type MetroLine, MetroMap, type MetroStation } from '.'

const at = (id: string, label: string, x: number, y: number): MetroStation => ({ id, label, x, y })

/** A small town, with one line that is slow and a bridge that is closed. */
const town: readonly MetroStation[] = [
  at('mill', 'Old Mill', 0, 0),
  at('park', 'Park', 1, 1),
  at('school', 'School', 2, 2),
  at('market', 'Market', 4, 2),
  at('hall', 'Town Hall', 6, 2),
  at('station', 'Central Station', 8, 2),
  at('harbour', 'Harbour', 10, 4),
  at('museum', 'Museum', 4, 0),
  at('hospital', 'Hospital', 4, 4),
  at('stadium', 'Stadium', 4, 5),
  at('gardens', 'Gardens', 9, 0),
  at('airport', 'Airport', 11, 0),
  at('bridge', 'Bridge', 6, 4),
  at('university', 'University', 8, 4),
  at('beach', 'Beach', 0, 4),
]
const lines: readonly MetroLine[] = [
  {
    id: 'valley',
    label: 'Valley line',
    signal: 'live',
    stations: ['mill', 'park', 'school', 'market', 'hall', 'station', 'harbour'],
  },
  {
    id: 'airport',
    label: 'Airport line',
    signal: 'live',
    stations: ['beach', 'school', 'market', 'hall', 'station', 'gardens', 'airport'],
    stretches: [
      { from: 'station', to: 'airport', signal: 'strained', note: 'trains every 20 min' },
    ],
  },
  {
    id: 'river',
    label: 'River line',
    signal: 'live',
    stations: ['museum', 'market', 'hospital', 'stadium'],
  },
  {
    id: 'east',
    label: 'East line',
    signal: 'live',
    stations: ['hospital', 'bridge', 'university', 'harbour'],
    stretches: [{ from: 'bridge', to: 'university', signal: 'failed', note: 'until Monday' }],
  },
]

/** What to learn before what, in a course about the web. */
const topics: readonly MetroStation[] = [
  at('html', 'Pages', 0, 1),
  at('css', 'Style sheets', 2, 1),
  at('layout', 'Layout', 4, 0),
  at('motion', 'Motion', 6, 0),
  at('js', 'Scripts', 4, 2),
  at('fetch', 'Asking a server', 6, 2),
  at('state', 'State', 8, 2),
  at('project', 'Your own app', 10, 1),
]
const course: readonly MetroLine[] = [
  {
    id: 'look',
    label: 'How it looks',
    stations: ['html', 'css', 'layout', 'motion', 'project'],
    stretches: [{ from: 'html', to: 'layout', signal: 'done' }],
  },
  {
    id: 'works',
    label: 'How it works',
    stations: ['html', 'css', 'js', 'fetch', 'state', 'project'],
    stretches: [
      { from: 'html', to: 'css', signal: 'done' },
      { from: 'css', to: 'js', signal: 'busy' },
    ],
  },
]

const maps = { town: 'a small town', course: 'a course' } as const
type Name = keyof typeof maps

function Maps() {
  const [name, setName] = useState<Name>('town')
  const [route, setRoute] = useState<readonly string[]>(['beach', 'university'])
  const press = (id: string) => setRoute((now) => (now.length === 1 ? [...now, id] : [id]))
  return (
    <div style={{ width: '100%', minWidth: 0, display: 'grid', gap: 16 }}>
      <SegmentedControl
        label="Map"
        options={(Object.keys(maps) as Name[]).map((value) => ({ value, label: maps[value] }))}
        value={name}
        onValueChange={setName}
        style={{ maxWidth: 360 }}
      />
      {name === 'town' ? (
        <>
          <MetroMap
            label="Metro of a small town"
            stations={town}
            lines={lines}
            route={route}
            selected={route.length === 1 ? route[0] : undefined}
            onStationPress={press}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <span>
              {route.length === 1
                ? 'Now press where to go.'
                : 'Press where you are, then where to go.'}
            </span>
            <Button variant="quiet" size="small" onClick={() => setRoute([])}>
              Clear
            </Button>
          </div>
        </>
      ) : (
        <MetroMap label="What to learn before what" stations={topics} lines={course} />
      )}
    </div>
  )
}

export default {
  title: 'MetroMap',
  order: 41.35,
  wide: true,
  note: 'You choose the places, and it draws the lines: level, upright and at 45 degrees. Press where you are and then where to go, and it finds the changes, around what is closed.',
  code: `<MetroMap label="metro" route={['mill', 'market', 'museum']}
  stations={[
    { id: 'mill', label: 'Old Mill', x: 0, y: 2 },
    { id: 'market', label: 'Market', x: 2, y: 2 },
    { id: 'museum', label: 'Museum', x: 2, y: 0 },
  ]}
  lines={[
    { id: 'blue', label: 'Blue line', stations: ['mill', 'market'], signal: 'live' },
    { id: 'red', label: 'Red line', stations: ['market', 'museum'] },
  ]} />`,
  Demo: Maps,
} satisfies Demo
