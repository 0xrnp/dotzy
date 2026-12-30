import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotzy } from '../look/provider'
import { descriptionOf } from '../test/description'
import { DateTimeField, type DateTimeFieldProps } from '.'
import { firstFrom, lastUpTo, momentOf, partsOf, toIsoMinute } from './moments'

const at = (date: number, hour = 0, minute = 0, month = 2) =>
  new Date(2027, month, date, hour, minute)
const View = (props: Partial<DateTimeFieldProps>) => (
  <Dotzy locale="en-GB">
    <DateTimeField {...props} label="Starts" />
  </Dotzy>
)
const group = () => screen.getByRole('group', { name: 'Starts' })
const day = () => within(group()).getByRole('button', { name: /^Day / })
const time = () => within(group()).getByLabelText<HTMLInputElement>('Time')
const enter = (value: string) => fireEvent.change(time(), { target: { value } })
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>('button', { name })
const closed = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
const sent = (name = 'start') =>
  new FormData(document.querySelector('form') as HTMLFormElement).get(name)

async function pick(name: RegExp) {
  await userEvent.click(day())
  await userEvent.click(button(name))
  await closed()
}
/** Focus goes to something else on the page. */
async function leave() {
  act(() => time().focus())
  act(() => time().blur())
}
/**
 * Does the work in another time zone. The tests run in a thread, where `TZ` changes nothing, so
 * local time is worked out here, by the rules of the language for hours that are missing or twice.
 */
async function inZone(timeZone: string, work: () => unknown) {
  const Real = Date
  const Format = Intl.DateTimeFormat
  const wall = new Format('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  })
  /** What a clock on the wall shows, as if that was UTC. */
  const shown = (time: number) => {
    const part = (type: string) =>
      Number(wall.formatToParts(time).find((one) => one.type === type)?.value)
    return Real.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
      part('second'),
    )
  }
  const DAY = 86_400_000
  const read = (clock: number) => {
    const before = clock - (shown(clock - DAY) - (clock - DAY))
    const after = clock - (shown(clock + DAY) - (clock + DAY))
    return shown(before) !== clock && shown(after) === clock ? after : before
  }
  class Zoned extends Real {
    constructor(...from: number[]) {
      const [year = 0, month = 0, ...others] = from
      if (from.length > 1) super(read(Real.UTC(year, month, ...others)))
      else if (from.length === 1) super(from[0] as number)
      else super()
    }
    #wall = () => new Real(shown(this.getTime()))
    override getFullYear = () => this.#wall().getUTCFullYear()
    override getMonth = () => this.#wall().getUTCMonth()
    override getDate = () => this.#wall().getUTCDate()
    override getDay = () => this.#wall().getUTCDay()
    override getHours = () => this.#wall().getUTCHours()
    override getMinutes = () => this.#wall().getUTCMinutes()
  }
  class Local extends Format {
    constructor(locale?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      super(locale, { timeZone, ...options })
    }
  }
  vi.stubGlobal('Date', Zoned)
  vi.stubGlobal('Intl', Object.create(Intl, { DateTimeFormat: { value: Local } }))
  try {
    await work()
  } finally {
    vi.unstubAllGlobals()
  }
}

function Page() {
  const [value, setValue] = useState<Date | null>(at(8, 10))
  return (
    <>
      <View value={value} onValueChange={setValue} />
      <output>{value ? 'moment' : 'null'}</output>
    </>
  )
}

function InForm({
  onSubmit,
  ...props
}: Partial<Omit<DateTimeFieldProps, 'onSubmit'>> & { onSubmit: () => undefined }) {
  return (
    <Form onSubmit={onSubmit}>
      <View name="start" min={at(8, 9)} {...props} />
    </Form>
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: at(15, 12) })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('moments', () => {
  it('go from parts and back, in every time zone', async () => {
    for (const zone of ['Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Kolkata', 'UTC']) {
      await inZone(zone, () => {
        const moment = at(8, 23, 45)
        expect(toIsoMinute(moment)).toBe('2027-03-08T23:45')
        expect(momentOf(partsOf(moment))).toEqual(moment)
      })
    }
  })

  it('are none in the hour that the clocks skip', () =>
    inZone('Europe/Amsterdam', () => {
      expect(momentOf({ day: at(28), time: '02:30' })).toBeNull()
      expect(momentOf({ day: at(28), time: '01:59' })).toEqual(at(28, 1, 59))
      expect(momentOf({ day: at(28), time: '03:00' })).toEqual(at(28, 3))
      // In autumn an hour comes twice, and the first one is meant.
      const twice = momentOf({ day: at(31, 0, 0, 9), time: '02:30' })
      expect(twice?.toISOString()).toBe('2027-10-31T00:30:00.000Z')
    }))

  it('are the second of an hour that comes twice, when the first is too early', () =>
    inZone('Europe/Amsterdam', () => {
      const min = new Date('2027-10-31T01:10:00.000Z')
      expect(firstFrom(min, 15)?.toISOString()).toBe('2027-10-31T01:15:00.000Z')
      const day = at(31, 0, 0, 9)
      expect(momentOf({ day, time: '02:30' }, min)?.toISOString()).toBe('2027-10-31T01:30:00.000Z')
      expect(momentOf({ day, time: '02:05' }, min)?.toISOString()).toBe('2027-10-31T00:05:00.000Z')
      expect(momentOf({ day, time: '01:30' }, min)?.toISOString()).toBe('2027-10-30T23:30:00.000Z')
    }))

  it('exist on a day without a midnight', () =>
    inZone('Africa/Cairo', () => {
      const first = at(30, 0, 0, 3)
      expect(first.getHours()).toBe(1)
      expect(momentOf({ day: first, time: '09:00' })).toEqual(at(30, 9, 0, 3))
    }))

  it('are rounded into the limits, to whole steps from midnight', () => {
    expect(firstFrom(new Date(2027, 2, 8, 10, 30, 5), 1)).toEqual(at(8, 10, 31))
    expect(firstFrom(at(8, 10, 31), 15)).toEqual(at(8, 10, 45))
    expect(firstFrom(at(8, 23, 50), 15)).toEqual(at(9))
    expect(lastUpTo(at(8, 10, 44), 15)).toEqual(at(8, 10, 30))
    expect(firstFrom(new Date(Number.NaN), 1)).toBeUndefined()
  })
})

describe('DateTimeField', () => {
  it('is null until both parts are there, and keeps what was filled in', async () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    expect(day().textContent).toBe('DayPick a date')
    await pick(/10 March/)
    expect(day().textContent).toBe('Day10 Mar 2027')
    expect(change).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(day()))
    enter('09:30')
    expect(change.mock.calls).toEqual([[at(10, 9, 30)]])
    enter('')
    expect(change).toHaveBeenLastCalledWith(null)
    expect(day().textContent).toBe('Day10 Mar 2027')
    await pick(/12 March/)
    expect(change).toHaveBeenCalledTimes(2)
    enter('10:00')
    expect(change).toHaveBeenLastCalledWith(at(12, 10))
  })

  it('takes the time first as well, and from its list', async () => {
    const change = vi.fn()
    render(
      <StrictMode>
        <View onValueChange={change} step={30} />
      </StrictMode>,
    )
    act(() => time().focus())
    await userEvent.keyboard(' ')
    const list = await screen.findByRole('dialog', { name: 'Choose a time Starts' })
    await userEvent.click(within(list).getByRole('radio', { name: '09' }))
    await userEvent.click(within(list).getByRole('radio', { name: '9:30' }))
    await userEvent.keyboard('{Enter}')
    await closed()
    expect(time().value).toBe('09:30')
    await pick(/10 March/)
    expect(change.mock.calls).toEqual([[at(10, 9, 30)]])
  })

  it('stays where the page keeps it, and empties when the page does', () => {
    const change = vi.fn()
    const { rerender } = render(<View value={at(8, 10)} onValueChange={change} />)
    enter('11:00')
    expect(change).toHaveBeenLastCalledWith(at(8, 11))
    expect(time().value).toBe('10:00')
    enter('')
    expect(change).toHaveBeenLastCalledWith(null)
    expect(time().value).toBe('10:00')
    rerender(<View value={at(9, 12)} onValueChange={change} />)
    rerender(<View value={null} onValueChange={change} />)
    expect(day().textContent).toBe('DayPick a date')
    expect(time().value).toBe('')
  })

  it('keeps the other part when the page keeps the value', () => {
    render(<Page />)
    enter('')
    expect(screen.getByRole('status').textContent).toBe('null')
    expect(day().textContent).toBe('Day8 Mar 2027')
    enter('11:15')
    expect(screen.getByRole('status').textContent).toBe('moment')
    expect(time().value).toBe('11:15')
  })

  it('holds the limits for the moment, not for the day and the time apart', async () => {
    render(<View min={at(8, 9)} max={at(12, 17)} defaultValue={at(10, 8)} />)
    await leave()
    expect(screen.queryByText(/^Choose/)).toBeNull()
    await userEvent.click(day())
    expect([7, 8, 12, 13].map((date) => button(new RegExp(` ${date} March`)).disabled)).toEqual([
      true,
      false,
      false,
      true,
    ])
    await userEvent.click(button(/ 8 March/))
    await closed()
    // It is said at once, because both parts are there.
    expect(screen.getByText(/^Choose a time from 8 Mar 2027.*09:00 to 12 Mar 2027.*17:00\.$/))
    expect(time().getAttribute('aria-invalid')).toBe('true')
    await userEvent.click(button('Choose a time'))
    const hour = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
    expect([hour('08').disabled, hour('09').disabled, hour('20').disabled]).toEqual([
      true,
      false,
      false,
    ])
    await userEvent.click(hour('09'))
    await userEvent.keyboard('{Escape}')
    await closed()
    expect(time().value).toBe('09:00')
    expect(screen.queryByText(/^Choose a time from/)).toBeNull()
  })

  it('asks for the other part only once it has been left', async () => {
    render(<View />)
    await pick(/10 March/)
    expect(screen.queryByText('Choose a time as well.')).toBeNull()
    await userEvent.tab()
    expect(document.activeElement).toBe(time())
    expect(screen.queryByText('Choose a time as well.')).toBeNull()
    act(() => time().blur())
    expect(screen.getByText('Choose a time as well.')).toBeTruthy()
    expect(descriptionOf(day())).toBe('Choose a time as well.')
  })

  it('says when a time is not on a step, or its day is not free', async () => {
    const { rerender } = render(<View value={at(10, 9, 10)} step={15} />)
    await leave()
    expect(screen.getByText('Use steps of 15 minutes.')).toBeTruthy()
    rerender(<View value={at(10, 9)} disabledDates={[at(10, 5)]} />)
    expect(screen.getByText('Choose another day.')).toBeTruthy()
    rerender(<View value={at(10, 9)} disabledDates={(date) => date.getDate() === 11} step={0} />)
    expect(screen.queryByText(/^Choose|^Use/)).toBeNull()
  })

  it('does not take a time that the clocks skip, but leaves it there and says why', () =>
    inZone('Europe/Amsterdam', async () => {
      const change = vi.fn()
      render(<View defaultValue={at(28, 1, 30)} onValueChange={change} />)
      enter('02:30')
      expect(change).toHaveBeenLastCalledWith(null)
      expect(time().value).toBe('02:30')
      await leave()
      screen.getByText('There is no 2:30 on 28 Mar 2027, because the clocks go forward.')
      enter('03:30')
      expect(change).toHaveBeenLastCalledWith(at(28, 3, 30))
      expect(screen.queryByText(/^There is no/)).toBeNull()
    }))

  it('gives a form local time, tells it of a change, and goes back on reset', async () => {
    const heard = vi.fn()
    render(
      <form onChange={() => heard(sent())}>
        <View name="start" defaultValue={at(8, 10, 5)} clearable />
      </form>,
    )
    const form = document.querySelector('form') as HTMLFormElement
    expect([...new FormData(form)]).toEqual([['start', '2027-03-08T10:05']])
    await pick(/12 March/)
    expect(heard.mock.calls).toEqual([['2027-03-12T10:05']])
    enter('')
    expect(sent()).toBe('')
    await act(async () => form.reset())
    expect(sent()).toBe('2027-03-08T10:05')
    expect(day().textContent).toBe('Day8 Mar 2027')
    expect(time().value).toBe('10:05')
  })

  it('forgets a half that was filled in when its form is reset', async () => {
    render(
      <form>
        <View name="start" />
      </form>,
    )
    await pick(/12 March/)
    await leave()
    await act(async () => document.querySelector('form')?.reset())
    expect(day().textContent).toBe('DayPick a date')
    expect(screen.queryByText('Choose a time as well.')).toBeNull()
  })

  it('counts in a form when it is missing, half filled in or too early', async () => {
    const send = vi.fn()
    const { rerender, unmount } = render(<InForm onSubmit={send} required />)
    expect(descriptionOf(day())).toBe('required')
    await userEvent.click(button('Send'))
    await userEvent.click(screen.getByRole('link', { name: /^Starts: / }))
    expect(document.activeElement).toBe(day())
    await pick(/10 March/)
    await userEvent.click(button(/try again/))
    await userEvent.click(screen.getByRole('link', { name: 'Starts: Choose a time as well.' }))
    expect(document.activeElement).toBe(time())
    enter('09:30')
    rerender(<InForm onSubmit={send} required />)
    await userEvent.click(button(/try again/))
    await waitFor(() => expect(send).toHaveBeenCalledTimes(1))
    unmount()
    // Nobody has touched this one.
    render(<InForm onSubmit={send} defaultValue={at(8, 8)} />)
    await userEvent.click(button('Send'))
    screen.getByRole('link', { name: /^Starts: Choose 8 Mar 2027.*09:00 or later\.$/ })
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('empties both parts with one button, also when only one is there', async () => {
    const change = vi.fn()
    render(<View defaultValue={at(8, 10)} onValueChange={change} clearable />)
    await userEvent.click(button('Clear Starts'))
    expect(change.mock.calls).toEqual([[null]])
    expect(time().value).toBe('')
    expect(document.activeElement).toBe(day())
    expect(screen.queryByRole('button', { name: 'Clear Starts' })).toBeNull()
    enter('10:00')
    await userEvent.click(button('Clear Starts'))
    expect(time().value).toBe('')
    expect(change).toHaveBeenCalledTimes(1)
  })

  it('makes sense of a date that is none, keeps what the page passes, and can be disabled', () => {
    const blur = vi.fn()
    const { rerender } = render(
      <View value={new Date(Number.NaN)} id="mine" className="own" onBlur={blur} />,
    )
    expect(day().textContent).toBe('DayPick a date')
    expect(group().id).toBe('mine')
    act(() => time().focus())
    act(() => time().blur())
    expect(blur).toHaveBeenCalledTimes(1)
    rerender(<View value={at(8, 10)} name="start" error="Too soon." disabled clearable />)
    expect(screen.queryByText('Too soon.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Clear Starts' })).toBeNull()
    expect([day(), time(), button('Choose a time')].map((one) => one.matches(':disabled'))).toEqual(
      [true, true, true],
    )
    expect(document.querySelector<HTMLInputElement>('input[name]')?.disabled).toBe(true)
  })

  it('shows the day of the visitor when a server is in another time zone', async () => {
    const page = () => <View value={new Date(Date.UTC(2027, 2, 8, 22))} />
    const box = document.body.appendChild(document.createElement('div'))
    await inZone('UTC', () => {
      box.innerHTML = renderToString(page())
    })
    expect(box.textContent).toContain('8 Mar 2027')
    await inZone('Asia/Kolkata', () => {
      let leavePage = () => {}
      act(() => {
        const root = hydrateRoot(box, page())
        leavePage = () => root.unmount()
      })
      expect(box.textContent).toContain('9 Mar 2027')
      expect(box.querySelector<HTMLInputElement>('input[type=time]')?.value).toBe('03:30')
      act(leavePage)
    })
    box.remove()
  })
})
