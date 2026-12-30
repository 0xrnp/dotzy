import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Uptime, type UptimeDay, type UptimeProps, type UptimeService } from '.'
import { daysFor, readDays, shareWriter, toDate } from './days'

const END = Date.UTC(2026, 10, 10) / 86_400_000
const LIMITS = { goodFrom: 1, badBelow: 0.95 }
const write = shareWriter('en-GB')
const on = (day: number) => `2026-11-${String(day).padStart(2, '0')}`

const api: UptimeDay[] = [
  { date: on(8), share: 0.9, note: 'Power cut' },
  { date: on(9), share: 0.98 },
  { date: on(10), share: 1 },
]
const services: UptimeService[] = [
  { id: 'site', name: 'Website', signal: 'live', days: [{ date: on(10), share: 1 }] },
  { id: 'api', name: 'API', signal: 'live', days: api },
]
const uptime = (props: Partial<UptimeProps> = {}) => (
  <Uptime label="services" services={services} period={5} {...props} />
)
const slider = (name: string) => screen.getByRole('slider', { name })
const reading = (name: string) => slider(name).getAttribute('aria-valuetext')
const summary = () => screen.getAllByRole('status')[0]?.textContent

describe('shareWriter', () => {
  it('says 100% only for everything, and never 0% of something', () => {
    expect(write(1)).toBe('100%')
    expect(write(0.99999999999)).toBe('99.99%')
    expect(write(0.99996)).toBe('99.99%')
    expect(write(0.5799)).toBe('57.99%')
    expect(write(0.000001)).toBe('< 0.01%')
    expect(write(0)).toBe('0%')
  })
})

describe('readDays', () => {
  const read = (days: UptimeDay[]) => readDays(days, END, 4, LIMITS)

  it('leaves days without data out of the mean', () => {
    const { cells, mean, counted } = read([
      { date: on(10), share: 0.5 },
      { date: on(8), share: 1 },
      { date: on(7), share: null },
    ])
    expect(cells.map(({ level }) => level)).toEqual(['none', 'good', 'none', 'much'])
    expect([mean, counted]).toEqual([0.75, 2])
    expect(read([]).mean).toBeNull()
  })

  it('counts a day with only a state', () => {
    const { cells, mean } = read([
      { date: on(8), signal: 'live' },
      { date: on(9), signal: 'strained' },
      { date: on(10), signal: 'down' },
    ])
    expect(cells.map(({ level }) => level)).toEqual(['none', 'good', 'some', 'much'])
    expect(mean).toBeCloseTo(2 / 3)
  })

  it('takes what is no share for no data, and what is no day for nothing', () => {
    const { cells, counted } = read([
      { date: on(7), share: 99.9 },
      { date: on(8), share: Number.NaN },
      { date: on(9), share: -1 },
      { date: '2026-02-30', share: 0 },
      { date: 'yesterday', share: 0 },
      { date: '2020-01-01', share: 0 },
    ])
    expect(cells.every(({ level }) => level === 'none')).toBe(true)
    expect(counted).toBe(0)
  })

  it('takes the later entry of a day that is there twice', () => {
    const twice = [
      { date: on(10), share: 0 },
      { date: on(10), share: 1 },
    ]
    expect(read(twice)).toMatchObject({ mean: 1, counted: 1 })
    expect(read([...twice, { date: on(10) }])).toMatchObject({ mean: null, counted: 0 })
  })

  it('has every day once, also when the clocks change', () => {
    const { cells } = readDays([], Date.UTC(2026, 3, 5) / 86_400_000, 30, LIMITS)
    const dates = cells.map(({ day }) => toDate(day).toISOString().slice(0, 10))
    expect(new Set(dates).size).toBe(30)
    expect([dates[0], dates.at(-1)]).toEqual(['2026-03-07', '2026-04-05'])
  })
})

it('shows as many days as have room', () => {
  expect(daysFor(90, 0)).toBe(90)
  expect(daysFor(90, 728)).toBe(90)
  expect(daysFor(90, 320)).toBe(30)
  expect(daysFor(365, 1100)).toBe(120)
  expect(daysFor(30, 320)).toBe(30)
  expect(daysFor(90, 20)).toBe(2)
})

describe('Uptime', () => {
  it('says what each service is now, and its share', () => {
    render(uptime())
    const items = within(screen.getByRole('list', { name: 'services' })).getAllByRole('listitem')
    expect(items[0]?.textContent).toBe('Websiteworks100% of 1 day')
    expect(items[1]?.textContent).toContain('APIworks96% of 3 days')
    expect(screen.getByText('The last 5 days')).toBeTruthy()
  })

  it('reads the days with the arrow keys, from the last one', async () => {
    render(uptime())
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toBe(slider('API'))
    expect(reading('API')).toMatch(/2026: 100%, no trouble$/)
    expect(slider('API').getAttribute('max')).toBe('4')
  })

  it('goes to the same day of the next service with up and down', async () => {
    render(uptime())
    slider('API').focus()
    fireEvent.change(slider('API'), { target: { value: '2' } })
    expect(reading('API')).toMatch(/90%, much trouble\. Power cut$/)
    await userEvent.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(slider('Website'))
    expect(reading('Website')).toMatch(/2026: no data$/)
    await userEvent.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(slider('Website'))
    await userEvent.keyboard('{ArrowDown}')
    expect(reading('API')).toMatch(/90%, much trouble\. Power cut$/)
    // Nothing is read once the focus has left.
    await userEvent.tab()
    expect(reading('API')).toMatch(/100%, no trouble$/)
  })

  it('lists the bad days with what happened, without pointing at them', () => {
    render(uptime())
    const bad = within(screen.getByRole('list', { name: 'Days with trouble' }))
    const [worst, some] = bad.getAllByRole('listitem').map((item) => item.textContent)
    expect(worst).toMatch(/2026: 90%, much trouble\. Power cut$/)
    expect(some).toMatch(/2026: 98%, some trouble$/)
  })

  it('says how all services are, in a place that is read out', () => {
    const { rerender } = render(uptime())
    expect(summary()).toBe('Everything works')
    const region = screen.getAllByRole('status')[0]
    const change = (...signals: UptimeService['signal'][]) =>
      rerender(
        uptime({
          services: signals.map((signal, i) => ({ id: `${i}`, name: `${i}`, signal, days: [] })),
        }),
      )
    change('live', 'down', 'live', 'live')
    expect(summary()).toBe('1 of 4 has trouble')
    expect(screen.getAllByRole('status')[0]).toBe(region)
    change('failed', 'strained')
    expect(summary()).toBe('2 of 2 have trouble')
    change('live', 'idle')
    expect(summary()).toBe('1 of 2 works')
    rerender(uptime({ summaryText: ({ all }) => `alle ${all}` }))
    expect(summary()).toBe('alle 2')
  })

  it('has no days to draw when no service has any', () => {
    render(uptime({ services: [{ id: 'a', name: 'A', signal: 'open', days: [] }] }))
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.getByText('switched off')).toBeTruthy()
    expect(screen.getByText('no data')).toBeTruthy()
  })

  it('takes two services with one id, and a signal that there is not', () => {
    const odd = { id: 'a', name: 'Odd', signal: 'sideways' as 'live', days: api }
    render(uptime({ services: [odd, { ...odd, name: 'Even', signal: 'live' }] }))
    expect(screen.getByText('not known')).toBeTruthy()
    expect(slider('Even')).not.toBe(slider('Odd'))
  })

  it('ends with the day that is asked for', () => {
    render(uptime({ end: on(9) }))
    expect(reading('API')).toMatch(/98%, some trouble$/)
  })

  it('tells empty from loading', () => {
    const { rerender } = render(uptime({ services: [], emptyText: 'no services' }))
    expect(screen.getByText('no services')).toBeTruthy()
    rerender(uptime({ services: [], emptyText: 'no services', loading: true }))
    expect(screen.queryByText('no services')).toBeNull()
    expect(screen.getByText('Loading')).toBeTruthy()
  })
})
