import { describe, expect, it } from 'vitest'
import { type Rows, routeOf, type Taken } from './route'
import { findCritical, type GanttTask, readPlan, rowsOf, signalOf } from './tasks'
import { cellsOf, dateWriter, isoDay, readTime, shiftTime, startOf } from './time'

const task = (id: string, start: string, end?: string, needs?: string[]): GanttTask => ({
  id,
  label: id.toUpperCase(),
  start,
  end,
  needs,
})
const WEEKEND = new Set([0, 6])

describe('days', () => {
  it('are the same days in every time zone', () => {
    const zone = process.env.TZ
    try {
      for (const one of ['Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Kolkata']) {
        process.env.TZ = one
        expect(readTime('2026-10-25', true)).toEqual(readTime('2026-10-25', false))
        expect(dateWriter('en-GB').moment({ at: 20751, whole: true })).toBe(
          dateWriter('en-GB').moment({ at: 20751, whole: true }),
        )
        expect(shiftTime('2026-10-24', 2)).toBe('2026-10-26')
        // The clocks change in the night between them, and the hour stays.
        const late = new Date(2026, 2, 7, 22, 30)
        const next = shiftTime(late, 1)
        expect([next.getDate(), next.getHours(), next.getMinutes()]).toEqual([8, 22, 30])
      }
    } finally {
      if (zone === undefined) delete process.env.TZ
      else process.env.TZ = zone
    }
  })

  it('that do not exist, or mean "never", are not read', () => {
    for (const bad of [
      '2026-02-31',
      '0001-01-01',
      '9999-12-31',
      'soon',
      '',
      null,
      12,
      new Date('x'),
    ])
      expect(readTime(bad, true)).toBeNull()
  })

  it('come in weeks, months and quarters', () => {
    const at = readTime('2026-11-18', true)?.at ?? 0
    expect(isoDay(startOf('week', at, 1))).toBe('2026-11-16')
    expect(isoDay(startOf('week', at, 0))).toBe('2026-11-15')
    expect(isoDay(startOf('quarter', at, 1))).toBe('2026-10-01')
    expect(isoDay(startOf('quarter', at, 1, 1))).toBe('2027-01-01')
    expect(cellsOf('month', at, at + 60, 1).map(({ from }) => isoDay(from))).toEqual([
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
    ])
  })
})

describe('a plan', () => {
  it('says what begins too early, and lets one task follow another', () => {
    const { needs } = readPlan(
      [
        task('a', '2026-10-05', '2026-10-06'),
        task('b', '2026-10-07', '2026-10-08', ['a']),
        task('c', '2026-10-08', '2026-10-09', ['b']),
        // A milestone can be on the day on which the work ends.
        task('d', '2026-10-09', undefined, ['c']),
      ],
      true,
    )
    expect(needs.map(({ early }) => early)).toEqual([false, true, false])
  })

  it('finds tasks that wait for each other, and goes on without them', () => {
    const plan = readPlan(
      [
        task('a', '2026-10-05', '2026-10-06', ['c']),
        task('b', '2026-10-07', '2026-10-08', ['a']),
        task('c', '2026-10-09', '2026-10-10', ['b']),
        task('d', '2026-10-12', '2026-10-13', ['c', 'd']),
      ],
      true,
    )
    expect(plan.loops.map((loop) => loop.map(({ key }) => key).sort())).toEqual([
      ['a', 'b', 'c'],
      ['d'],
    ])
    expect(plan.needs.filter(({ loop }) => loop)).toHaveLength(4)
    expect(findCritical(plan, WEEKEND).size).toBeGreaterThan(0)
  })

  it('reads a chain of 20,000 tasks, all with one id, or in a ring', () => {
    const long = Array.from({ length: 20_000 }, (_, i) =>
      task(`t${i}`, '2026-10-05', '2026-10-06', [`t${(i + 1) % 20_000}`]),
    )
    expect(readPlan(long, true).loops).toHaveLength(1)
    const same = readPlan(
      long.map((one) => ({ ...one, id: 'x' })),
      true,
    )
    expect(same.byKey.size).toBe(20_000)
  })

  it('survives data that no page should give', () => {
    const bad: unknown[] = [
      null,
      undefined,
      {},
      { id: 'constructor', label: 5, start: 'x', end: 'y', needs: 'z', progress: Number.NaN },
      { id: 'back', label: 'Back', start: '2026-10-09', end: '2026-10-01', needs: ['gone'] },
      {
        id: 'throws',
        get start() {
          throw new Error('no')
        },
      },
    ]
    const plan = readPlan(bad as GanttTask[], true)
    expect(plan.byKey.get('back')).toMatchObject({ timed: true, milestone: false })
    expect(plan.byKey.get('constructor')).toMatchObject({ timed: false, progress: undefined })
    expect(plan.byKey.has('throws')).toBe(false)
    expect(plan.problems.join()).toContain('needs "gone", which is not there')
    expect(rowsOf(plan, new Set()).length).toBe(plan.works.length)
  })

  it('knows what decides the end, over a weekend but not over a free day', () => {
    const plan = readPlan(
      [
        task('free', '2026-10-01', '2026-10-07'),
        // Until Friday, and on from Monday.
        task('a', '2026-10-08', '2026-10-09', ['free']),
        task('b', '2026-10-12', '2026-10-13', ['a']),
        task('beside', '2026-10-12', '2026-10-12', ['a']),
        task('end', '2026-10-14', undefined, ['b', 'beside']),
      ],
      true,
    )
    const names = (off: Set<number>) =>
      [...findCritical(plan, off)].flatMap((one) => ('key' in one ? [one.key] : [])).sort()
    expect(names(WEEKEND)).toEqual(['a', 'b', 'end', 'free'])
    expect(names(new Set())).toEqual(['b', 'end'])
  })

  it('tells from the progress how a task goes, and only then that it is late', () => {
    const today = readTime('2026-10-20', true)?.at ?? 0
    const goes = (progress: number | undefined, end = '2026-10-19') => {
      const [work] = readPlan([{ ...task('a', '2026-10-05', end), progress }], true).works
      return work && signalOf(work, today)
    }
    expect([goes(undefined), goes(0), goes(0.4), goes(1)]).toEqual([
      'idle',
      'strained',
      'strained',
      'done',
    ])
    // On its last day it is not late yet.
    expect([goes(0, '2026-10-20'), goes(0.4, '2026-10-20')]).toEqual(['idle', 'live'])
  })
})

describe('a wire', () => {
  it('never crosses a bar between the two that it joins', () => {
    let state = 5
    const next = (most: number) => {
      state = (state * 48271) % 2147483647
      return state % most
    }
    for (let round = 0; round < 400; round++) {
      const bars = Array.from({ length: 12 }, (): Taken => {
        const left = next(600)
        return next(6) === 0 ? null : [left, left + 8 + next(300)]
      })
      const [a, b] = [next(12), next(12)]
      const [from, to] = [bars[a], bars[b]]
      if (a === b || !from || !to) continue
      const rows: Rows = { height: 40, middle: 20, half: 10, takenAt: (row) => bars[row] ?? null }
      const corners = routeOf({ x: from[1], row: a, left: to[0], right: to[1], to: b }, rows)
      expect(corners[0]).toEqual([from[1], a * 40 + 20])
      corners.forEach(([x2, y2], i) => {
        const [x1, y1] = corners[i - 1] ?? [x2, y2]
        expect(x1 === x2 || y1 === y2).toBe(true)
        bars.forEach((bar, row) => {
          if (!bar) return
          const top = row * 40 + 10
          const apart =
            Math.max(x1, x2) <= bar[0] ||
            Math.min(x1, x2) >= bar[1] ||
            Math.max(y1, y2) <= top ||
            Math.min(y1, y2) >= top + 20
          expect(apart, `round ${round}, row ${row}`).toBe(true)
        })
      })
    }
  })
})
