import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import { Dotwork } from '../look/provider'
import { type Sizes, Stage } from '../picture/stage'
import { Pipeline, type PipelineJob } from '.'
import { durationFormat } from './duration'
import { arrangeJobs, jobKey, lookOf, markKey, placeJobs } from './layout'

const jobs: PipelineJob[] = [
  { id: 'deploy', label: 'deploy', needs: ['test', 'build'], state: 'waiting' },
  { id: 'install', label: 'install', state: 'done', startedAt: 0, endedAt: 23_000 },
  { id: 'test', label: 'unit tests', needs: ['install'], state: 'running' },
  { id: 'build', label: 'build', needs: ['install'], state: 'done', startedAt: 0, endedAt: 3400 },
]
const patch = (id: string, change: Partial<PipelineJob>) =>
  jobs.map((job) => (job.id === id ? { ...job, ...change } : job))
const all = (state: PipelineJob['state']) => jobs.map((job) => ({ ...job, state }))

/** The different colours of all wires, as the last render gave them. */
function colorsOfWires() {
  const seen = vi.spyOn(Stage.prototype, 'show')
  return () => {
    const scene = seen.mock.lastCall?.[0]
    return [...new Set(scene?.links.map(({ look }) => look.color))]
  }
}
/** `stages` times `side` jobs, each needing all or two of the stage before. */
const grid = (stages: number, side: number, all: boolean): PipelineJob[] =>
  Array.from({ length: stages * side }, (_, n) => {
    const [stage, i] = [Math.floor(n / side), n % side]
    const before = all ? Array.from({ length: side }, (_, k) => k) : [i, (i + 1) % side]
    const needs = stage > 0 ? before.map((k) => `${stage - 1}-${k}`) : []
    return { id: `${stage}-${i}`, label: `job ${stage}-${i}`, needs, state: 'done' }
  })

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Pipeline', () => {
  it('is a named figure that says every job, its state and what it needs', () => {
    render(
      <Dotwork locale="en">
        <Pipeline label="Release" jobs={jobs} />
      </Dotwork>,
    )
    const figure = screen.getByRole('figure', { name: 'Release' })
    expect(within(figure).queryByRole('button')).toBeNull()
    expect(figure.textContent).toContain('install, passed, 23s')
    expect(figure.textContent).toContain('build, passed, 3.4sNeeds install.')
    expect(figure.textContent).toContain('deploy, waitingNeeds unit tests, build.')
  })

  it('reads in the order the jobs run, whatever the order of the props', () => {
    render(<Pipeline label="Release" jobs={jobs} onJobPress={() => {}} />)
    const names = screen.getAllByRole('button').map((one) => one.textContent?.split(',')[0])
    expect(names).toEqual(['install', 'unit tests', 'build', 'deploy'])
  })

  it('makes every job a button that reports its id', async () => {
    const press = vi.fn()
    render(<Pipeline label="Release" jobs={jobs} selected="build" onJobPress={press} />)
    await userEvent.click(screen.getByRole('button', { name: /^unit tests.*running/ }))
    screen.getByRole('button', { name: /^deploy/, description: 'Needs unit tests, build.' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(press.mock.calls).toEqual([['test'], ['deploy']])
    expect(screen.getByRole('button', { current: true }).textContent).toContain('build')
  })

  it('counts the time of a running job, and stops when it is over', () => {
    vi.useFakeTimers({ now: 100_000 })
    const at = (change: Partial<PipelineJob>) => (
      <Dotwork locale="en">
        <Pipeline label="Release" jobs={patch('test', change)} />
      </Dotwork>
    )
    const { rerender } = render(at({ startedAt: 97_500 }))
    const figure = screen.getByRole('figure')
    expect(figure.textContent).toContain('unit tests, running, 2s')
    act(() => vi.advanceTimersByTime(600))
    expect(figure.textContent).toContain('unit tests, running, 3s')
    act(() => vi.advanceTimersByTime(62_000))
    expect(figure.textContent).toContain('unit tests, running, 1m 5s')
    rerender(at({ state: 'done', startedAt: 97_500, endedAt: 100_000 }))
    expect(figure.textContent).toContain('unit tests, passed, 2.5s')
  })

  it('says a failure and the end of a good run once each', () => {
    const { rerender } = render(<Pipeline label="Release" jobs={jobs} />)
    const news = () => screen.getByRole('status').textContent
    expect(news()).toBe('')
    rerender(<Pipeline label="Release" jobs={patch('test', { state: 'failed', note: '2 of 9' })} />)
    expect(news()).toBe('unit tests: failed.')
    expect(screen.getByRole('figure').textContent).toContain('unit tests, failed, 2 of 9')
    rerender(<Pipeline label="Release" jobs={all('done')} />)
    expect(news()).toBe('Everything passed.')
    rerender(<Pipeline label="Release" jobs={all('skipped')} />)
    expect(news()).toBe('')
  })

  it('takes words of its own', () => {
    const states = {
      waiting: 'wartet',
      running: 'läuft',
      done: 'fertig',
      failed: 'kaputt',
      skipped: 'entfällt',
    }
    render(
      <Pipeline
        label="Release"
        jobs={jobs}
        labels={{ states, needs: (names) => `Braucht ${names}.` }}
      />,
    )
    expect(screen.getByRole('figure').textContent).toContain('deploy, wartetBraucht')
  })

  it('gives its colour at once to the wires that work, and never to damage', () => {
    const page = (color: string | undefined, list = all('done')) => (
      <Pipeline label="Release" jobs={list} color={color} />
    )
    const wires = colorsOfWires()
    const { rerender } = render(page('good'))
    expect(wires()).toEqual(['good'])
    rerender(page('#8b7cf6'))
    expect(wires()).toEqual(['#8b7cf6'])
    const mark = screen.getByRole('figure').style.getPropertyValue('--dw-pipeline-work')
    expect(mark).toBe('#8b7cf6')
    rerender(
      page('good', [
        { id: 'a', label: 'a', state: 'failed' },
        { id: 'b', label: 'b', needs: ['a'], state: 'waiting' },
      ]),
    )
    expect(wires()).toEqual([undefined])
    rerender(page(undefined))
    expect(wires()).toEqual([undefined])
  })

  it('keeps the same buttons, and the focus, when the colour of the run changes', async () => {
    const focus = vi.fn()
    const blur = vi.fn()
    const page = (color?: string) => (
      <Pipeline
        label="Release"
        jobs={jobs}
        color={color}
        onJobPress={() => {}}
        onFocus={focus}
        onBlur={blur}
      />
    )
    const { rerender } = render(page())
    await userEvent.tab()
    const before = document.activeElement
    expect(before?.textContent).toContain('install')
    rerender(page('good'))
    expect(document.activeElement).toBe(before)
    expect([focus.mock.calls.length, blur.mock.calls.length]).toEqual([1, 0])
  })

  it('leaves out times that are not numbers, and says a need once', () => {
    const wrong = jobs.map((job) => ({
      ...job,
      needs: job.needs && [...job.needs, ...job.needs],
      startedAt: Number.NaN,
      endedAt: job.id === 'build' ? undefined : Number.NaN,
    }))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.useFakeTimers()
    render(<Pipeline label="Release" jobs={wrong} />)
    expect(vi.getTimerCount()).toBe(0)
    const text = screen.getByRole('figure').textContent
    expect(text).toContain('install, passedunit tests, runningNeeds install.build, passed')
    expect(text).toContain('Needs unit tests, build.')
    expect(text).not.toContain('NaN')
  })

  it('says when there is nothing yet', () => {
    render(<Pipeline label="Release" jobs={[]} />)
    expect(screen.getByText('No jobs yet')).toBeTruthy()
  })

  it('warns about a need that does not exist, and draws the rest', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      <Pipeline
        label="Release"
        jobs={patch('build', { needs: ['instal'] })}
        onJobPress={() => {}}
      />,
    )
    expect(warn.mock.calls).toEqual([
      ['Pipeline: link "instal" to "build" is ignored, there is no node "instal".'],
    ])
    expect(screen.getAllByRole('button')).toHaveLength(4)
    expect(screen.getByRole('figure').textContent).not.toContain('instal.')
  })
})

describe('the wire between two jobs', () => {
  const signal = (from: PipelineJob['state'], to: PipelineJob['state'], passed = false) =>
    lookOf(from, to, passed).signal

  it('flows into a job that runs, and is lit when that job has passed', () => {
    expect(signal('waiting', 'waiting')).toBe('idle')
    expect(signal('running', 'waiting')).toBe('idle')
    expect(signal('done', 'waiting')).toBe('done')
    expect(signal('done', 'running')).toBe('busy')
    expect(signal('done', 'done')).toBe('done')
    expect(signal('done', 'failed')).toBe('done')
  })

  it('breaks behind the job that failed, and is open where nothing ever ran', () => {
    expect(signal('failed', 'waiting')).toBe('failed')
    expect(signal('failed', 'skipped')).toBe('failed')
    expect(signal('done', 'skipped')).toBe('open')
    expect(signal('skipped', 'skipped')).toBe('open')
    // Cleaning up runs also after a failure.
    expect(signal('failed', 'running')).toBe('busy')
    expect(signal('failed', 'done')).toBe('done')
  })

  it('is lit and flows from end to end when everything has passed', () => {
    expect(lookOf('done', 'done', true)).toMatchObject({ signal: 'live', value: 1 })
    expect(signal('done', 'skipped', true)).toBe('open')
  })

  it('knows that a run has passed only when its last job has', () => {
    const wires = (state: PipelineJob['state']) => {
      const show = vi.spyOn(Wire.prototype, 'show')
      const { unmount } = render(
        <Pipeline
          label="Release"
          jobs={all('done').map((job, i) => (i ? job : { ...job, state }))}
        />,
      )
      const signals = show.mock.calls.map(([name]) => name)
      show.mockRestore()
      unmount()
      return signals
    }
    expect(wires('done')).toEqual(['live', 'live', 'live', 'live'])
    expect(wires('running').toSorted()).toEqual(['busy', 'busy', 'done', 'done'])
    expect(wires('failed')).toEqual(['done', 'done', 'done', 'done'])
  })

  it('in a very large run stays lit when it has passed, and flows only where something runs', () => {
    const wires = (list: PipelineJob[]) => {
      const show = vi.spyOn(Wire.prototype, 'show')
      const { unmount } = render(<Pipeline label="Release" jobs={list} />)
      const signals = [...new Set(show.mock.calls.map(([name]) => name))]
      show.mockRestore()
      unmount()
      return signals.toSorted()
    }
    expect(wires(grid(3, 5, true))).toEqual(['live'])
    // Many links between few jobs, and many jobs with few links.
    expect(wires(grid(2, 13, true))).toEqual(['done'])
    expect(wires(grid(7, 10, false))).toEqual(['done'])
    const last = grid(2, 13, true).map((job, i, { length }) =>
      i === length - 1 ? { ...job, state: 'running' as const } : job,
    )
    expect(wires(last)).toEqual(['busy', 'done'])
  })
})

describe('the places of jobs', () => {
  const sizes: Sizes = {
    node: (key) => (key.startsWith('job') ? { width: 110, height: 47 } : { width: 18, height: 18 }),
    label: () => ({ width: 0, height: 0 }),
  }
  const needs = [
    { from: 'install', to: 'lint' },
    { from: 'install', to: 'test' },
    { from: 'install', to: 'build' },
    { from: 'build', to: 'image' },
    { from: 'image', to: 'deploy' },
    { from: 'test', to: 'deploy' },
  ]
  const ids = ['install', 'lint', 'test', 'build', 'image', 'deploy']
  const columns = (names: string[], links = needs) =>
    arrangeJobs(names, links).columns.map((column) =>
      column.flatMap(({ node }) => (node === null ? [] : [node])).toSorted(),
    )

  it('gives a job the column in which it can run, also when nothing needs it', () => {
    expect(columns(ids)).toEqual([['install'], ['build', 'lint', 'test'], ['image'], ['deploy']])
    expect(columns(['a', 'b'], [])).toEqual([['a', 'b']])
    expect(columns([], [])).toEqual([])
  })

  it('still draws needs that go in a circle', () => {
    const circle = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'a' },
    ]
    const arrangement = arrangeJobs(['a', 'b'], circle)
    for (const room of [900, 200]) {
      const { nodes, paths } = placeJobs(arrangement, sizes, room)
      expect(nodes.size).toBe(4)
      for (const path of paths.values()) expect(path.length).toBeGreaterThan(2)
    }
  })

  it('runs from left to right with room, and from top to bottom without', () => {
    const arrangement = arrangeJobs(ids, needs)
    const place = (id: string, room: number) =>
      placeJobs(arrangement, sizes, room).nodes.get(markKey(id)) ?? [Number.NaN, Number.NaN]
    const order = ['install', 'test', 'image', 'deploy']
    const wide = order.map((id) => place(id, 1100)[0])
    expect(wide).toEqual(wide.toSorted((a, b) => a - b))
    expect(new Set(wide).size).toBe(4)
    const narrow = order.map((id) => place(id, 330)[1])
    expect(narrow).toEqual(narrow.toSorted((a, b) => a - b))
    expect(placeJobs(arrangement, sizes, 330).width).toBe(330)
  })

  it('on a narrow page keeps every wire away from the marks and words of other jobs', () => {
    const arrangement = arrangeJobs(ids, needs)
    const { nodes, paths } = placeJobs(arrangement, sizes, 330)
    for (const { key, from, to } of arrangement.routes) {
      for (const id of ids) {
        const [x, y] = nodes.get(markKey(id)) ?? [0, 0]
        const words = (nodes.get(jobKey(id))?.[0] ?? 0) - 55
        for (const [px, py] of paths.get(key) ?? []) {
          expect(px).toBeLessThan(words)
          if (id === from || id === to) continue
          expect(Math.abs(px - x) < 9 && Math.abs(py - y) < 9).toBe(false)
        }
      }
    }
  })
})

describe('many jobs with the same needs, on a narrow page', () => {
  const sizes: Sizes = {
    node: (key) => (key.startsWith('job') ? { width: 110, height: 47 } : { width: 18, height: 18 }),
    label: () => ({ width: 0, height: 0 }),
  }
  const shards = Array.from({ length: 14 }, (_, i) => `shard ${i}`)
  const needs = [
    ...shards.flatMap((id) => [
      { from: 'install', to: id },
      { from: id, to: 'deploy' },
    ]),
    { from: 'lint', to: 'deploy' },
  ]
  const ids = ['install', 'lint', ...shards, 'deploy']
  const linksOf = (list: PipelineJob[]) =>
    list.flatMap(({ id: to, needs = [] }) => needs.map((from) => ({ from, to })))

  it('puts them in one lane, and no wire runs through the mark of another job', () => {
    const arrangement = arrangeJobs(ids, needs)
    const { nodes, paths } = placeJobs(arrangement, sizes, 330)
    const markOf = (id: string) => nodes.get(markKey(id)) ?? [Number.NaN, Number.NaN]
    expect(new Set(shards.map((id) => markOf(id)[0])).size).toBe(1)
    expect(paths.size).toBe(needs.length)
    for (const { key, from, to } of arrangement.routes) {
      const path = paths.get(key) ?? []
      // Long straight parts have no points of their own.
      const points = path.flatMap(([x, y], i) => {
        const [ax, ay] = path[i - 1] ?? [x, y]
        return Array.from({ length: 200 }, (_, n) => {
          const t = n / 199
          return [ax + (x - ax) * t, ay + (y - ay) * t] as const
        })
      })
      for (const id of ids) {
        const [x, y] = markOf(id)
        const words = (nodes.get(jobKey(id))?.[0] ?? 0) - 55
        const hits = points.filter(([px, py]) => Math.abs(px - x) < 11 && Math.abs(py - y) < 11)
        expect(hits, `${from} to ${to} at ${id}`).toEqual([])
        expect(points.every(([px]) => px < words)).toBe(true)
      }
    }
  })

  it('draws a dense run with few wires, and still at least one for every job', () => {
    const list = grid(3, 20, true)
    const arrangement = arrangeJobs(
      list.map(({ id }) => id),
      linksOf(list),
    )
    const { paths } = placeJobs(arrangement, sizes, 330)
    expect(arrangement.routes).toHaveLength(800)
    expect(paths.size).toBe(2 * 39)
    const drawn = arrangement.routes.filter(({ key }) => paths.has(key))
    const joined = new Set(drawn.flatMap(({ from, to }) => [from, to]))
    expect(joined.size).toBe(60)
    // Also where every job could have a lane of its own.
    const loose = grid(4, 10, true)
    const names = loose.map(({ id }) => id)
    expect(placeJobs(arrangeJobs(names, linksOf(loose)), sizes, 700).paths.size).toBe(3 * 19)
  })
})

describe('durationFormat', () => {
  it('uses the largest unit that fits, and never rounds up to a full one', () => {
    const format = durationFormat('en')
    const written = [0, 0.417, 4.2, 42, 312, 999.7, 3400, 9960, 42_000, 59_700, 130_000, 3_900_000]
    expect(written.map(format)).toEqual([
      '0ms',
      '0.42ms',
      '4.2ms',
      '42ms',
      '312ms',
      '1s',
      '3.4s',
      '10s',
      '42s',
      '1m',
      '2m 10s',
      '1h 5m',
    ])
    expect(format(3_599_700)).toBe('1h')
    expect(format(7_199_000)).toBe('2h')
    expect(durationFormat('de')(3400)).toContain('3,4')
  })
})
