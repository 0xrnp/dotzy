import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type GraphLink, GraphView } from '.'
import { breadthFirst, depthFirst, dijkstra, orderFrames } from './graph-view.demo'
import { arrangeByLinks, arrangeFree } from './layout'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)

describe('GraphView', () => {
  const nodes = [{ id: 'a', label: 'home' }, { id: 'b' }, { id: 'c' }]
  const links: GraphLink[] = [
    { from: 'a', to: 'b', weight: 4 },
    { from: 'c', to: 'a' },
  ]

  it('says neighbours, weights, notes and marks', () => {
    const frame = {
      caption: '',
      notes: { a: 0, b: 4 },
      marks: { active: ['a'], waiting: ['b'] },
      linkMarks: { active: [['b', 'a'] as const] },
    }
    render(<GraphView label="Town" nodes={nodes} links={links} frames={[frame]} />)
    expect(read()).toEqual([
      'home, 0, active; next to b (4), c',
      'b, 4, waiting; next to home (4)',
      'c; next to home',
      // The light runs from b to a, although the link was given the other way round.
      'b → home, active',
    ])
  })

  it('follows arrows when it is directed, and ignores links to nowhere', () => {
    render(
      <GraphView
        label="Town"
        directed
        nodes={nodes}
        links={[...links, { from: 'a', to: 'nowhere' }]}
        frames={[{ caption: '' }]}
      />,
    )
    expect(read()).toEqual(['home; leads to b (4)', 'b', 'c; leads to home'])
  })
})

describe('layout', () => {
  const sizes = {
    node: (id: string) => ({ width: 30 + id.length * 9, height: 40 }),
    label: () => ({ width: 18, height: 18 }),
  }
  const spots = [
    { id: 'home', x: 0, y: 50 },
    { id: 'park', x: 35, y: 10 },
    { id: 'long name here', x: 40, y: 12 },
    { id: 'market', x: 100, y: 90 },
  ]
  const joins = [
    { key: '1', from: 'home', to: 'park' },
    { key: '2', from: 'park', to: 'market' },
    { key: '3', from: 'park', to: 'long name here' },
  ]

  it('keeps free places apart, also when they are given close together', () => {
    for (const room of [0, 340, 1200]) {
      const { nodes, paths, width } = arrangeFree(spots, joins, false, sizes, room)
      spots.forEach(({ id }, i) => {
        const [x, y] = nodes.get(id) ?? [0, 0]
        const one = sizes.node(id)
        expect(x - one.width / 2).toBeGreaterThanOrEqual(0)
        expect(x + one.width / 2).toBeLessThanOrEqual(width)
        for (const { id: other } of spots.slice(i + 1)) {
          const [ox, oy] = nodes.get(other) ?? [0, 0]
          const two = sizes.node(other)
          const clear =
            Math.abs(ox - x) > (one.width + two.width) / 2 ||
            Math.abs(oy - y) > (one.height + two.height) / 2
          expect(clear).toBe(true)
        }
      })
      for (const path of paths.values()) {
        const [a, b] = [path[0], path.at(-1)]
        if (!a || !b) throw new Error('no line')
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(18)
      }
    }
  })

  it('arranges a graph without places, and keeps the direction of every link', () => {
    const turned = [...joins, { key: '4', from: 'market', to: 'home' }]
    for (const directed of [true, false]) {
      const { nodes, paths } = arrangeByLinks(spots, turned, directed)(sizes, 700)
      expect(nodes.size).toBe(4)
      for (const { key, from, to } of turned) {
        const [start, end] = [paths.get(key)?.[0], paths.get(key)?.at(-1)]
        const near = (id: string, point: readonly number[] | undefined) =>
          Math.abs((nodes.get(id)?.[0] ?? 0) - (point?.[0] ?? 0)) < sizes.node(id).width / 2 + 9
        expect(near(from, start) && near(to, end)).toBe(true)
      }
    }
  })
})

/** Graphs with weights from 1 to 9, and no order in them. */
function wild(seed: number): GraphLink[] {
  let state = seed
  const random = (below: number) => {
    state = (state * 48271) % 2147483647
    return state % below
  }
  const names = [...'abcdefg']
  return names.flatMap((from, i) =>
    names
      .slice(i + 1)
      .flatMap((to) => (random(3) === 0 ? [{ from, to, weight: 1 + random(9) }] : [])),
  )
}

/** All shortest distances, worked out in another way: Floyd and Warshall. */
function distances(links: readonly GraphLink[], weighted: boolean) {
  const names = [...'abcdefg']
  const far = new Map<string, number>()
  const at = (a: string, b: string) => (a === b ? 0 : (far.get(a + b) ?? Number.POSITIVE_INFINITY))
  for (const { from, to, weight } of links) {
    far.set(from + to, weighted ? Number(weight) : 1)
    far.set(to + from, weighted ? Number(weight) : 1)
  }
  for (const via of names)
    for (const a of names)
      for (const b of names) far.set(a + b, Math.min(at(a, b), at(a, via) + at(via, b)))
  return at
}

describe('searches', () => {
  const lengthOf = (links: readonly GraphLink[], pairs: readonly (readonly string[])[] = []) =>
    pairs.reduce((sum, [a, b]) => {
      const link = links.find(
        ({ from, to }) => (from === a && to === b) || (from === b && to === a),
      )
      return sum + Number(link?.weight ?? Number.NaN)
    }, 0)

  it('find the shortest paths, or say that there is none', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const links = wild(seed)
      const steps = distances(links, false)
      const minutes = distances(links, true)
      for (const goal of 'bcdefg') {
        const breadth = breadthFirst(links, 'a', goal).at(-1)?.graph
        const cheap = dijkstra(links, 'a', goal).at(-1)?.graph
        const depth = depthFirst(links, 'a', goal).at(-1)?.graph
        if (steps('a', goal) === Number.POSITIVE_INFINITY) {
          for (const end of [breadth, cheap, depth]) expect(end?.caption).toContain('no path leads')
          continue
        }
        expect(breadth?.linkMarks?.active).toHaveLength(steps('a', goal))
        expect(lengthOf(links, breadth?.linkMarks?.active)).not.toBeNaN()
        expect(lengthOf(links, cheap?.linkMarks?.active)).toBe(minutes('a', goal))
        expect(cheap?.notes?.[goal]).toBe(minutes('a', goal))
        expect(depth?.marks?.active?.[0]).toBe('a')
        expect(depth?.marks?.active?.at(-1)).toBe(goal)
        expect(lengthOf(links, depth?.linkMarks?.active)).not.toBeNaN()
      }
    }
  })

  it('visits nodes in the order of their distance', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const links = wild(seed)
      const far = distances(links, true)
      const visits = dijkstra(links, 'a', 'none').flatMap(({ graph }) => {
        const found = /^(?:Visit )?`(\w)`(?: is the closest| first)/.exec(graph.caption)
        return found?.[1] ? [far('a', found[1])] : []
      })
      expect(visits.length).toBeGreaterThan(0)
      expect(visits).toEqual(visits.toSorted((a, b) => a - b))
    }
  })
})

describe('orderFrames', () => {
  const orderOf = (ids: string[], links: GraphLink[]) => {
    const last = orderFrames(ids, links).at(-1)
    return { done: [...(last?.marks?.done ?? [])], caption: last?.caption }
  }

  it('never does anything before what it waits for', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const links = wild(seed)
      const { done } = orderOf([...'gfedcba'], links)
      expect(done).toHaveLength(7)
      for (const { from, to } of links) expect(done.indexOf(from)).toBeLessThan(done.indexOf(to))
    }
  })

  it('finds a circle', () => {
    const { done, caption } = orderOf(
      ['a', 'b', 'c'],
      [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'c' },
        { from: 'c', to: 'b' },
      ],
    )
    expect(done).toEqual(['a'])
    expect(caption).toContain('there is no order')
  })
})
