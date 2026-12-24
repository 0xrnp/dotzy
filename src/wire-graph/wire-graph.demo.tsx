import { useEffect, useMemo, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import type { Signal } from '../engine'
import { useDotwork } from '../look/provider'
import { SegmentedControl } from '../toggle'
import { WireGraph, type WireGraphHandle, type WireGraphLink } from '.'

const shop: readonly WireGraphLink[] = [
  { from: 'catalog', to: 'browse' },
  { from: 'search', to: 'browse', needs: 'optional' },
  { from: 'orders', to: 'browse', needs: 'optional' },
  { from: 'catalog', to: 'buy' },
  { from: 'checkout', to: 'buy' },
  { from: 'orders', to: 'track-order' },
  { from: 'payments', to: 'checkout' },
  { from: 'orders', to: 'checkout' },
  { from: 'email', to: 'checkout', needs: 'optional' },
  { from: 'products-db', to: 'catalog', needs: 'any' },
  { from: 'products-replica', to: 'catalog', needs: 'any' },
  { from: 'cache', to: 'catalog', needs: 'optional' },
  { from: 'products-db', to: 'search' },
  { from: 'orders-db', to: 'orders' },
  { from: 'card-network', to: 'payments' },
]

type Links = readonly WireGraphLink[]
type Health = 'works' | 'worse' | 'down'
type State = Pick<WireGraphLink, 'signal' | 'value' | 'rate'>
type Step = { at: number; of: string | WireGraphLink; state: State }

const NOTES: Partial<Record<Signal, string>> = {
  failed: 'fails',
  down: 'stops',
  strained: 'gets worse',
}
/** Seconds a failure takes to run along one link. */
const RUN = 0.45
/** Seconds the last failure gets to fade before the next one runs. */
const FADE = 0.6

interface Run {
  links: Links
  failed: ReadonlySet<string>
  /** Seconds between a part failing and its links showing it. */
  lead: number
}

/** How a part does, when what comes along each of its links does this well. */
function judge(id: string, links: Links, along: (link: WireGraphLink) => Health): Health {
  const health = (needs: WireGraphLink['needs']) =>
    links.filter((l) => l.to === id && (l.needs ?? 'all') === needs).map(along)
  const [all, any, optional] = [health('all'), health('any'), health('optional')]
  if (all.includes('down') || (any.length > 0 && any.every((h) => h === 'down'))) return 'down'
  const hurt = [...all, ...any].some((h) => h !== 'works') || optional.includes('down')
  return hurt ? 'worse' : 'works'
}

/** How everything does in the end. Health only gets worse, so this always settles. */
function settle(links: Links, failed: ReadonlySet<string>) {
  const end = new Map<string, Health>([...failed].map((id) => [id, 'down']))
  for (let moved = true; moved; ) {
    moved = false
    for (const { to } of links) {
      const next = failed.has(to) ? 'down' : judge(to, links, (l) => end.get(l.from) ?? 'works')
      if (next === (end.get(to) ?? 'works')) continue
      end.set(to, next)
      moved = true
    }
  }
  return end
}

/** The way there, one link after another. */
function schedule({ links, failed, lead }: Run): Step[] {
  const end = settle(links, failed)
  const steps: Step[] = []
  const now = new Map<string, Health>()
  const arrived = new Map<WireGraphLink, Health>()
  const hit = (id: string, next: Health, at: number) => {
    if (next === 'works' || next === now.get(id) || now.get(id) === 'down') return
    now.set(id, next)
    const signal = failed.has(id) ? 'failed' : next === 'down' ? 'down' : 'strained'
    steps.push({ at, of: id, state: { signal } })
    at += signal === 'failed' ? lead : 0
    for (const link of links.filter((l) => l.from === id)) {
      const spared =
        link.needs === 'optional' ||
        (link.needs === 'any' &&
          links.some((l) => l.to === link.to && l.needs === 'any' && end.get(l.from) !== 'down'))
      if (next === 'worse') {
        if (link.needs === 'optional') continue
        steps.push({ at, of: link, state: { signal: 'strained' } })
      } else if (spared) {
        const half = RUN * 0.65
        steps.push({ at, of: link, state: { signal: 'down', value: 0.5, rate: 0.5 / half } })
        steps.push({ at: at + half, of: link, state: { signal: 'failed' } })
      } else steps.push({ at, of: link, state: { signal: 'down', rate: 1 / RUN } })
      waiting.push({ at: at + RUN, link, next })
    }
  }
  const waiting: { at: number; link: WireGraphLink; next: Health }[] = []
  for (const id of failed) hit(id, 'down', 0)
  while (waiting.length > 0) {
    waiting.sort((a, b) => a.at - b.at)
    const first = waiting.shift()
    if (!first) break
    arrived.set(first.link, first.next)
    const { to } = first.link
    hit(to, failed.has(to) ? 'down' : judge(to, links, (l) => arrived.get(l) ?? 'works'), first.at)
  }
  return steps.sort((a, b) => a.at - b.at)
}

const list = new Intl.ListFormat('en')
const count = (ids: string[], one: string, many: string) =>
  ids.length > 0 ? `${list.format(ids)} ${ids.length > 1 ? many : one}` : ''

function sentence(links: Links, failed: ReadonlySet<string>) {
  if (failed.size === 0) return 'Everything works. Press any part to take it down.'
  const end = settle(links, failed)
  const goals = [...new Set(links.map((l) => l.to))].filter(
    (id) => !failed.has(id) && !links.some((l) => l.from === id),
  )
  const effects = [
    count(
      goals.filter((id) => end.get(id) === 'down'),
      'stops',
      'stop',
    ),
    count(
      goals.filter((id) => end.get(id) === 'worse'),
      'gets worse',
      'get worse',
    ),
  ].filter(Boolean)
  return `When ${count([...failed], 'fails', 'fail')}, ${effects.join(', and ') || 'nobody would notice'}.`
}

const colors = { theme: undefined, green: 'good', 'your own': '#8b7cf6' } as const
type ColorName = keyof typeof colors
const colorNames = Object.keys(colors) as ColorName[]

function WireGraphDemo() {
  const { motion } = useDotwork()
  const graph = useRef<WireGraphHandle>(null)
  const [color, setColor] = useState<ColorName>('theme')
  const [run, setRun] = useState<Run>({ links: shop, failed: new Set(), lead: 0 })
  const { links, failed } = run
  const steps = useMemo(() => schedule(run), [run])
  const [played, setPlayed] = useState({ steps, done: 0 })
  const done = motion === 'off' ? steps.length : played.steps === steps ? played.done : 0

  useEffect(() => {
    const next = steps[done]
    if (!next) return
    const wait = next.at - (steps[done - 1]?.at ?? 0)
    const timer = setTimeout(() => {
      setPlayed({ steps, done: done + 1 })
      if (typeof next.of === 'string') graph.current?.scrollToNode(next.of)
    }, wait * 1000)
    return () => clearTimeout(timer)
  }, [steps, done])

  const now = new Map(steps.slice(0, done).map(({ of, state }) => [of, state]))
  const nodes = [...new Set(links.flatMap(({ from, to }) => [from, to]))].map((id) => {
    const signal = now.get(id)?.signal ?? 'live'
    return { id, label: id, signal, note: NOTES[signal] }
  })
  const alone = [...failed].find(
    (id) =>
      !links.some((l) => l.to === id) &&
      links.some((l) => l.from === id && (l.needs ?? 'all') === 'all'),
  )

  const change = (next: Partial<Run>) =>
    setRun({ links, failed, lead: failed.size > 0 ? FADE : 0, ...next })
  const press = (id: string) => {
    const next = new Set(failed)
    if (!next.delete(id)) next.add(id)
    change({ failed: next })
  }
  const addStandby = (id: string) =>
    change({
      links: links.flatMap((link): WireGraphLink[] =>
        link.from === id && (link.needs ?? 'all') === 'all'
          ? [
              { ...link, needs: 'any' },
              { from: `${id}-standby`, to: link.to, needs: 'any' },
            ]
          : [link],
      ),
    })

  return (
    <div style={{ width: '100%' }}>
      <p role="status" style={{ minHeight: '3.1em' }}>
        {sentence(links, failed)}
      </p>
      <WireGraph
        ref={graph}
        label="What the shop depends on"
        nodes={nodes}
        links={links.map((link) => ({ signal: 'live', ...link, ...now.get(link) }))}
        color={colors[color]}
        onNodePress={press}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'end', gap: '0 32px' }}>
        <SegmentedControl
          label="Colour of what works"
          options={colorNames.map((value) => ({ value, label: value }))}
          value={color}
          onValueChange={setColor}
          style={{ flex: '0 1 420px' }}
        />
        <Button
          variant="quiet"
          disabled={failed.size === 0 && links === shop}
          onClick={() => change({ links: shop, failed: new Set() })}
        >
          start again
        </Button>
        {alone ? (
          <Button variant="quiet" onClick={() => addStandby(alone)}>
            give {alone} a standby
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export default {
  title: 'WireGraph',
  order: 40,
  note: 'Names and links in, a drawing out. Three strands: needed. Two: one of several is enough. One: can be missed. `color` is for all of it or for one link.',
  code: "<WireGraph label=\"shop\" color=\"good\" nodes={nodes} links={[{ from: 'db', to: 'orders', signal: 'live' }]} />",
  wide: true,
  Demo: WireGraphDemo,
} satisfies Demo
