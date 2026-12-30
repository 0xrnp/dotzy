import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { type FlameFrame, FlameGraph } from '.'

/** One page of a shop, as a profiler wrote it down: stacks, and milliseconds. */
const page = `
GET /cart;read session;cache get 9
GET /cart;read session;parse json 4
GET /cart;load cart;select items;send query 6
GET /cart;load cart;select items;wait for database 58
GET /cart;load cart;select items;build rows;parse date 31
GET /cart;load cart;select items;build rows 12
GET /cart;load cart;select prices;send query 5
GET /cart;load cart;select prices;wait for database 41
GET /cart;load cart;select prices;build rows;parse date 9
GET /cart;load cart;work out discounts;match rules;run regex 47
GET /cart;load cart;work out discounts;match rules 13
GET /cart;load cart;work out discounts 6
GET /cart;render page;render header;render menu 8
GET /cart;render page;render header 3
GET /cart;render page;render list;render item;format price;make formatter 122
GET /cart;render page;render list;render item;format price 11
GET /cart;render page;render list;render item;escape text 14
GET /cart;render page;render list;render item 9
GET /cart;render page;render footer 5
GET /cart;compress 26
GET /cart 3
clean up memory;mark 24
clean up memory;sweep 11
`

/** Random-looking, but the same on every visit. */
const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
const verbs = ['read', 'parse', 'check', 'visit', 'link', 'print', 'copy', 'merge']
const things = ['file', 'token', 'type', 'module', 'scope', 'node', 'import', 'name']

/** A build with 10,000 different places in its stacks, many of them too small to draw. */
function build(): FlameFrame[] {
  const make = (value: number, places: number, seed: number): FlameFrame => {
    const pick = (list: string[], n: number) => list[Math.floor(noise(n) * list.length)]
    const name = `${pick(verbs, seed)} ${pick(things, seed + 0.5)} ${Math.floor(noise(seed + 0.7) * 40)}`
    const children: FlameFrame[] = []
    let rest = value * (0.86 + 0.14 * noise(seed + 0.3))
    for (let left = places - 1; left > 0; ) {
      const share = 0.4 + 0.5 * noise(seed + left * 0.37)
      const inside = Math.max(1, Math.round(left * share))
      children.push(make(rest * share, inside, seed * 1.31 + left * 7.7 + 1))
      rest -= rest * share
      left -= inside
    }
    return { name, value, children }
  }
  return [make(17_000, 10_000, 1)]
}

/** A function that calls itself, once for every folder inside another. */
const folders = Array.from({ length: 48 }, (_, i) => {
  const way = Array.from({ length: i + 1 }, () => 'copy folder').join(';')
  return `backup;${way};copy file ${20 + 60 * noise(i)}\nbackup;${way} ${4 * noise(i + 99)}`
}).join('\n')

const views = ['one request', 'deep stacks', '10,000 frames', 'loading', 'empty'] as const
const names = {
  'one request': 'time of one request for the cart',
  'deep stacks': 'time of a backup',
  '10,000 frames': 'time of a build',
  loading: 'time of one request for the cart',
  empty: 'time of one request for the cart',
}

function Flames() {
  const [view, setView] = useState<(typeof views)[number]>('one request')
  const [big] = useState(build)
  const none = view === 'loading' || view === 'empty'
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <FlameGraph
        key={view}
        label={names[view]}
        frames={none ? [] : view === 'one request' ? page : view === 'deep stacks' ? folders : big}
        defaultSearch={view === 'one request' ? 'format' : view === 'deep stacks' ? 'folder' : ''}
        format={(value) => `${value.toFixed(value < 10 ? 1 : 0)} ms`}
        loading={view === 'loading'}
        emptyText="no samples yet"
      />
    </div>
  )
}

export default {
  title: 'FlameGraph',
  order: 41.25,
  wide: true,
  note: 'Each frame stands under the one that called it, and is as wide as the time it took. Left and right mean nothing. Press a frame to give it the whole width, and Escape leads back.',
  code: `<FlameGraph label="time of one request" defaultSearch="format"
  frames={[
    'GET /cart;load cart;wait for database 99',
    'GET /cart;render page;format price 133',
    'GET /cart;render page 31',
  ].join('\\n')} />`,
  Demo: Flames,
} satisfies Demo
