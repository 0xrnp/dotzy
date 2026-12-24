import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { type ArrayFrame, ArrayView } from '../array-view'
import { Player } from '../player'
import { Select } from '../select'
import { SegmentedControl } from '../toggle'
import { type GraphFrame, type GraphLink, type GraphNode, GraphView } from '.'

/** A step shows the graph, and beside it the nodes that wait for their turn. */
interface SearchStep {
  graph: GraphFrame
  waiting: ArrayFrame
}

type Pair = readonly [from: string, to: string]

const list = new Intl.ListFormat('en')
const names = (ids: readonly string[]) => list.format(ids.map((id) => `\`${id}\``))

/** Neighbours of every node, in the order of the links, which can be walked both ways. */
function neighboursOf(links: readonly GraphLink[]) {
  return (id: string) =>
    links.flatMap(({ from, to, weight = 1 }) =>
      from === id
        ? [{ id: to, weight: Number(weight) }]
        : to === id
          ? [{ id: from, weight: Number(weight) }]
          : [],
    )
}

/** Follows the notes about where we came from, from the goal back to the start. */
function pathTo(goal: string, cameFrom: ReadonlyMap<string, string | null>) {
  const path = [goal]
  for (let from = cameFrom.get(goal); from; from = cameFrom.get(from)) path.unshift(from)
  return path
}
const pairs = (path: readonly string[]): Pair[] =>
  path.slice(1).map((to, i): Pair => [path[i] ?? to, to])

/** Breadth first: a queue, so everything one link away is visited before anything two links away. */
export function breadthFirst(links: readonly GraphLink[], start: string, goal: string) {
  const neighbours = neighboursOf(links)
  const cameFrom = new Map<string, string | null>([[start, null]])
  const queue = [start]
  const visited: string[] = []
  const steps: SearchStep[] = []
  const show = (caption: string, active: string[], linkMarks: GraphFrame['linkMarks'] = {}) => {
    const waiting = queue.filter((id) => !active.includes(id))
    const seen = visited.filter((id) => !active.includes(id))
    steps.push({
      graph: { caption, marks: { active, done: seen, waiting }, linkMarks },
      waiting: { caption, values: [...queue] },
    })
  }

  show(`Go from \`${start}\` to \`${goal}\`. Put \`${start}\` in the queue.`, [])
  while (queue.length > 0) {
    const here = queue.shift()
    if (here === undefined) break
    visited.push(here)
    if (here === goal) {
      const path = pathTo(goal, cameFrom)
      const many = path.length - 1
      show(
        `\`${goal}\` is at the front. No path has fewer links than this one, which has ${many}.`,
        path,
        { active: pairs(path) },
      )
      return steps
    }
    const found = neighbours(here)
      .map(({ id }) => id)
      .filter((id) => !cameFrom.has(id))
    show(
      `Take \`${here}\` from the front of the queue.${found.length > 0 ? '' : ' It leads nowhere new.'}`,
      [here],
    )
    if (found.length === 0) continue
    for (const id of found) {
      cameFrom.set(id, here)
      queue.push(id)
    }
    show(
      `${names(found)} ${found.length > 1 ? 'are' : 'is'} new. To the back of the queue.`,
      [here],
      {
        active: found.map((id): Pair => [here, id]),
      },
    )
  }
  show(`The queue is empty, so no path leads to \`${goal}\`.`, [])
  return steps
}

/** Depth first: always on from the newest node, and back only when there is no way on. */
export function depthFirst(links: readonly GraphLink[], start: string, goal: string) {
  const neighbours = neighboursOf(links)
  const stack = [start]
  const visited = new Set([start])
  const steps: SearchStep[] = []
  const show = (caption: string, active: string[], linkMarks: GraphFrame['linkMarks'] = {}) => {
    const done = [...visited].filter((id) => !active.includes(id))
    steps.push({
      graph: { caption, marks: { active, done }, linkMarks },
      waiting: { caption, values: [...stack] },
    })
  }

  show(`Go from \`${start}\` to \`${goal}\`. The stack holds the way we took.`, [start])
  for (let here = stack.at(-1); here !== undefined; here = stack.at(-1)) {
    if (here === goal) {
      show(
        `This is \`${goal}\`, and the stack is the path. It is a path, but nothing says it is the shortest.`,
        [...stack],
        { active: pairs(stack) },
      )
      return steps
    }
    const next = neighbours(here).find(({ id }) => !visited.has(id))
    if (next) {
      visited.add(next.id)
      stack.push(next.id)
      show(
        `\`${next.id}\` is the first new neighbour of \`${here}\`. Go there at once.`,
        [next.id],
        {
          active: [[here, next.id]],
          done: pairs(stack.slice(0, -1)),
        },
      )
    } else {
      stack.pop()
      const back = stack.at(-1)
      show(
        `\`${here}\` leads nowhere new${back ? `, so go back to \`${back}\`` : ''}.`,
        back ? [back] : [],
        { done: pairs(stack) },
      )
    }
  }
  show(`The stack is empty, so no path leads to \`${goal}\`.`, [])
  return steps
}

/** Dijkstra: always visit the node that is closest to the start. Weights must not be negative. */
export function dijkstra(links: readonly GraphLink[], start: string, goal: string) {
  const neighbours = neighboursOf(links)
  const distance = new Map([[start, 0]])
  const cameFrom = new Map<string, string | null>([[start, null]])
  const visited = new Set<string>()
  const steps: SearchStep[] = []
  const waiting = () =>
    [...distance].filter(([id]) => !visited.has(id)).sort(([, a], [, b]) => a - b)
  const show = (caption: string, active: string[], linkMarks: GraphFrame['linkMarks'] = {}) => {
    const rest = waiting()
    steps.push({
      graph: {
        caption,
        marks: {
          active,
          done: [...visited].filter((id) => !active.includes(id)),
          waiting: rest.map(([id]) => id).filter((id) => !active.includes(id)),
        },
        linkMarks,
        notes: Object.fromEntries(distance),
      },
      waiting: { caption, values: rest.map(([id, far]) => ({ id, value: `${id} ${far}` })) },
    })
  }

  show(`Under each place is the shortest way found so far. \`${start}\` is 0 away from itself.`, [])
  for (let [first] = waiting(); first; [first] = waiting()) {
    const [here, far] = first
    visited.add(here)
    if (here === goal) {
      const path = pathTo(goal, cameFrom)
      show(`\`${goal}\` is the closest one left, so ${far} is the shortest way.`, path, {
        active: pairs(path),
      })
      return steps
    }
    show(
      here === start
        ? `Visit \`${here}\` first.`
        : `\`${here}\` is the closest one left. No other way to it can be shorter, so ${far} is final.`,
      [here],
    )
    for (const { id, weight } of neighbours(here)) {
      if (visited.has(id)) continue
      const before = distance.get(id)
      const now = far + weight
      const sum = `${far} + ${weight} = ${now}`
      if (before !== undefined && before <= now) {
        show(
          `To \`${id}\` over \`${here}\`: ${sum}. That is not less than ${before}, so keep ${before}.`,
          [here],
          {
            muted: [[here, id]],
          },
        )
        continue
      }
      distance.set(id, now)
      cameFrom.set(id, here)
      show(
        `To \`${id}\` over \`${here}\`: ${sum}.${before === undefined ? '' : ` That is less than ${before}, so write it down.`}`,
        [here],
        { active: [[here, id]] },
      )
    }
  }
  show(`Nothing is left to visit, so no path leads to \`${goal}\`.`, [])
  return steps
}

/** Topological order: do whatever waits for nothing, until nothing is left. */
export function orderFrames(ids: readonly string[], links: readonly GraphLink[]): GraphFrame[] {
  const done: string[] = []
  const frames: GraphFrame[] = []
  const waitsFor = (id: string) =>
    links.filter(({ from, to }) => to === id && !done.includes(from)).length
  const ready = () => ids.filter((id) => !done.includes(id) && waitsFor(id) === 0)
  const show = (caption: string, active: string[], linkMarks: GraphFrame['linkMarks'] = {}) => {
    frames.push({
      caption,
      marks: { active, done: [...done], waiting: ready().filter((id) => !active.includes(id)) },
      linkMarks,
      notes: Object.fromEntries(
        ids.map((id) => [id, done.includes(id) ? `step ${done.indexOf(id) + 1}` : waitsFor(id)]),
      ),
    })
  }

  show('An arrow means "comes before". Under each name is how many others it still waits for.', [])
  for (let [next] = ready(); next !== undefined; [next] = ready()) {
    const here = next
    show(`\`${here}\` waits for nothing, so do it now.`, [here])
    done.push(here)
    const freed = links.filter(({ from }) => from === here).map(({ to }) => to)
    if (freed.length > 0)
      show(`${names(freed)} ${freed.length > 1 ? 'wait' : 'waits'} for one less.`, [], {
        active: freed.map((id): Pair => [here, id]),
      })
  }
  const stuck = ids.filter((id) => !done.includes(id))
  show(
    stuck.length > 0
      ? `${names(stuck)} wait for each other in a circle, so there is no order.`
      : `One order that works: ${done.join(', ')}.`,
    [],
  )
  return frames
}

const tasks = ['install', 'types', 'lint', 'test', 'build', 'publish']
const before: GraphLink[] = [
  { from: 'install', to: 'types' },
  { from: 'install', to: 'lint' },
  { from: 'install', to: 'test' },
  { from: 'types', to: 'build' },
  { from: 'build', to: 'publish' },
  { from: 'test', to: 'publish' },
  { from: 'lint', to: 'publish' },
]
const order = orderFrames(tasks, before)

const places: GraphNode[] = [
  { id: 'home', x: 0, y: 50 },
  { id: 'park', x: 35, y: 10 },
  { id: 'school', x: 25, y: 100 },
  { id: 'market', x: 55, y: 60 },
  { id: 'library', x: 75, y: 0 },
  { id: 'station', x: 65, y: 115 },
  { id: 'office', x: 100, y: 55 },
]
/** Weights are minutes. */
const roads: GraphLink[] = [
  { from: 'home', to: 'park', weight: 7 },
  { from: 'home', to: 'school', weight: 2 },
  { from: 'park', to: 'library', weight: 3 },
  { from: 'park', to: 'office', weight: 6 },
  { from: 'school', to: 'market', weight: 3 },
  { from: 'school', to: 'station', weight: 8 },
  { from: 'market', to: 'park', weight: 1 },
  { from: 'market', to: 'station', weight: 4 },
  { from: 'market', to: 'office', weight: 5 },
  { from: 'library', to: 'office', weight: 4 },
  { from: 'station', to: 'office', weight: 2 },
]

const searches = {
  breadth: { label: 'breadth first', run: breadthFirst, kind: 'queue', side: 'Queue' },
  depth: { label: 'depth first', run: depthFirst, kind: 'stack', side: 'Stack' },
  dijkstra: { label: 'Dijkstra', run: dijkstra, kind: 'queue', side: 'Closest first' },
} as const
type Search = keyof typeof searches
const kinds: Search[] = ['breadth', 'depth', 'dijkstra']

function GraphViewDemo() {
  const [search, setSearch] = useState<Search>('breadth')
  const [goal, setGoal] = useState('office')
  const { label, run, kind, side } = searches[search]
  const steps = run(roads, 'home', goal)
  const frames = steps.map(({ graph }) => graph)
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px 40px' }}>
        <div style={{ flex: '1 1 320px', maxWidth: 460 }}>
          <SegmentedControl
            label="search"
            options={kinds.map((value) => ({ value, label: searches[value].label }))}
            value={search}
            onValueChange={setSearch}
          />
        </div>
        <div style={{ flex: '0 1 200px' }}>
          <Select
            label="from home to"
            options={places.slice(1).map(({ id }) => ({ value: id, label: id }))}
            value={goal}
            onValueChange={setGoal}
          />
        </div>
      </div>
      <Player key={`${search} ${goal}`} frames={frames} label={label}>
        <div
          style={{
            display: 'grid',
            gap: 28,
            alignItems: 'center',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          }}
        >
          <GraphView
            label="Ways through a town, in minutes"
            nodes={places}
            links={roads}
            frames={frames}
            markLabels={{
              active: 'now, or on the path',
              done: 'visited',
              ...(search === 'depth' ? {} : { waiting: 'found, waits for its turn' }),
            }}
          />
          <ArrayView label={side} kind={kind} frames={steps.map(({ waiting }) => waiting)} />
        </div>
      </Player>
      <Player frames={order} label="Order of tasks" style={{ marginTop: 28 }}>
        <GraphView
          label="Tasks of a release, and what each one waits for"
          directed
          nodes={tasks.map((id) => ({ id }))}
          links={before}
          frames={order}
          markLabels={{ waiting: 'ready', done: 'finished' }}
        />
      </Player>
    </div>
  )
}

export default {
  title: 'GraphView',
  order: 113,
  wide: true,
  note: 'Searches and shortest paths. Give the nodes places, or let it arrange them. The queue beside it is an ArrayView in the same player.',
  code: '<GraphView label="Town" nodes={nodes} links={links} frames={frames} />',
  Demo: GraphViewDemo,
} satisfies Demo
