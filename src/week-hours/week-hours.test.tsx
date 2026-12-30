import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotzy } from '../look/provider'
import { WeekHours, type WeekHoursProps, type WeekHoursValue } from '.'

const span = (from: string, to: string) => ({ from, to })
const NONE = { MO: [], TU: [], WE: [], TH: [], FR: [], SA: [], SU: [] }
const field = (props: Partial<WeekHoursProps> = {}, language = 'en-GB') => (
  <Dotzy locale={language}>
    <WeekHours label="Shop" {...props} />
  </Dotzy>
)
const time = (name: string) => screen.getByLabelText<HTMLInputElement>(name, { selector: 'input' })
const button = (name: string) => screen.getByRole('button', { name })
const said = () => screen.getAllByRole('status')[0]?.textContent
const type = (name: string, value: string) => fireEvent.change(time(name), { target: { value } })
async function choose(day: string, action: string) {
  await userEvent.click(button(`Copy or change ${day}`))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
  await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
}
const days = () =>
  [...document.querySelectorAll('.dz-week-hours-name')].map((one) => one.textContent)

afterEach(() => {
  vi.useRealTimers()
})

it('opens a day, with a break after the first hours', async () => {
  const onValueChange = vi.fn()
  render(field({ onValueChange }))
  expect(screen.getByRole('group', { name: 'Shop' })).toBeTruthy()
  expect(screen.getAllByText('Closed')).toHaveLength(7)
  await userEvent.click(button('Add hours on Tuesday'))
  expect(onValueChange).toHaveBeenLastCalledWith({ ...NONE, TU: [span('09:00', '17:00')] })
  expect(document.activeElement).toBe(time('Tuesday, opens'))
  type('Tuesday, closes', '12:00')
  await userEvent.click(button('Add hours on Tuesday'))
  expect(onValueChange).toHaveBeenLastCalledWith({
    ...NONE,
    TU: [span('09:00', '12:00'), span('13:00', '17:00')],
  })
  expect(document.activeElement).toBe(time('Tuesday, opens, 2'))
})

it('keeps the focus near a span that is removed, and brings it back', async () => {
  const onValueChange = vi.fn()
  const MO = [span('08:00', '10:00'), span('11:00', '13:00'), span('14:00', '16:00')]
  render(field({ defaultValue: { MO }, onValueChange }))
  await userEvent.click(button('Remove 11:00 to 13:00 on Monday'))
  expect(document.activeElement).toBe(button('Remove 14:00 to 16:00 on Monday'))
  expect(said()).toBe('11:00 to 13:00 removed on Monday.')
  await userEvent.click(document.activeElement as Element)
  expect(document.activeElement).toBe(button('Remove 8:00 to 10:00 on Monday'))
  await userEvent.click(document.activeElement as Element)
  expect(document.activeElement).toBe(button('Add hours on Monday'))
  expect(onValueChange).toHaveBeenLastCalledWith(NONE)
  await userEvent.click(button('Undo'))
  expect(onValueChange).toHaveBeenLastCalledWith({ ...NONE, MO: [span('08:00', '10:00')] })
  expect(document.activeElement).toBe(button('Copy or change Monday'))
  expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
})

it('copies a day to all or to the days of work, and says so', async () => {
  const onValueChange = vi.fn()
  const one = [span('10:00', '14:00')]
  render(field({ defaultValue: { SA: one, SU: [span('11:00', '12:00')] }, onValueChange }))
  await choose('Saturday', 'Copy to Monday to Friday')
  expect(onValueChange).toHaveBeenLastCalledWith({
    MO: one,
    TU: one,
    WE: one,
    TH: one,
    FR: one,
    SA: one,
    SU: [span('11:00', '12:00')],
  })
  expect(said()).toBe('Saturday copied to Monday to Friday.')
  await choose('Saturday', 'Copy to all days')
  expect(onValueChange.mock.lastCall?.[0].SU).toEqual(one)
  expect(said()).toBe('Saturday copied to all days.')
  await userEvent.click(button('Undo'))
  expect(onValueChange.mock.lastCall?.[0].SU).toEqual([span('11:00', '12:00')])
})

it('says in words when it is over midnight or a whole day', async () => {
  const onValueChange = vi.fn()
  render(field({ defaultValue: { FR: [span('22:00', '02:00')] }, onValueChange }))
  expect(screen.getByText('Until 2:00 on Saturday')).toBeTruthy()
  await choose('Friday', 'Open all day')
  expect(onValueChange).toHaveBeenLastCalledWith({ ...NONE, FR: [span('00:00', '00:00')] })
  expect(screen.getByText('Open all day')).toBeTruthy()
  await choose('Friday', 'Closed on this day')
  expect(onValueChange).toHaveBeenLastCalledWith(NONE)
})

it('names what overlaps, also in the night to another day, and stops the form', async () => {
  const onSubmit = vi.fn(async (_: FormData) => {})
  const hours: WeekHoursValue = {
    MO: [span('01:00', '03:00'), span('09:00', '12:00'), span('11:00', '15:00')],
    SU: [span('22:00', '02:00')],
  }
  render(<Form onSubmit={onSubmit}>{field({ defaultValue: hours, name: 'hours' })}</Form>)
  const shown = () =>
    [...document.querySelectorAll('.dz-week-hours-wrong')].map((one) => one.textContent)
  expect(shown()).toEqual(['Overlaps with 9:00 to 12:00.', 'Overlaps with 1:00 to 3:00 on Monday.'])
  expect(time('Monday, opens, 3').getAttribute('aria-invalid')).toBe('true')
  await userEvent.click(button('Send'))
  expect(onSubmit).not.toHaveBeenCalled()
  await userEvent.click(await screen.findByRole('link', { name: /Monday, opens, 3/ }))
  expect(document.activeElement).toBe(time('Monday, opens, 3'))
  // One that ends where the next begins is fine.
  type('Monday, opens, 3', '12:00')
  type('Sunday, closes', '01:00')
  expect(shown()).toEqual([])
  await userEvent.click(button('Not sent, try again'))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(JSON.parse(String(onSubmit.mock.calls[0]?.[0].get('hours'))).SU).toEqual([
    span('22:00', '01:00'),
  ])
})

it('waits with what is missing until the span is left, and leaves it out of the value', async () => {
  const onValueChange = vi.fn()
  render(field({ defaultValue: { MO: [span('09:00', '17:00')] }, onValueChange }))
  act(() => time('Monday, closes').focus())
  type('Monday, closes', '')
  expect(onValueChange).toHaveBeenLastCalledWith(NONE)
  expect(screen.queryByText('Fill in both times.', { selector: '.dz-week-hours-wrong' })).toBeNull()
  act(() => time('Monday, closes').blur())
  expect(screen.getByText('Fill in both times.', { selector: '.dz-week-hours-wrong' })).toBeTruthy()
})

it('has to be open at some time when it is required, and is reset with the form', async () => {
  const onSubmit = vi.fn()
  render(
    <Form onSubmit={onSubmit} actions={<button type="reset">Reset</button>}>
      {field({ required: true, name: 'hours' })}
    </Form>,
  )
  await userEvent.click(button('Send'))
  expect(onSubmit).not.toHaveBeenCalled()
  await userEvent.click(button('Add hours on Monday'))
  expect(time('Monday, opens').value).toBe('09:00')
  await userEvent.click(button('Reset'))
  expect(screen.getAllByText('Closed')).toHaveLength(7)
})

it('begins the week as the visitor does, in the language of the visitor', () => {
  const { unmount } = render(field({}, 'en-US'))
  expect(days()[0]).toBe('Sunday')
  unmount()
  render(field({}, 'de-DE'))
  expect(days()).toEqual([
    'Montag',
    'Dienstag',
    'Mittwoch',
    'Donnerstag',
    'Freitag',
    'Samstag',
    'Sonntag',
  ])
})

it('follows a page that keeps the value, and reads what makes no sense', () => {
  const { rerender, unmount } = render(field({ value: { TU: [span('9', '17:00')] } }))
  expect(time('Tuesday, opens').value).toBe('')
  expect(time('Tuesday, closes').value).toBe('17:00')
  rerender(field({ value: { MO: [span('09:00', '24:00')] } }))
  expect(time('Monday, closes').value).toBe('00:00')
  expect(screen.getAllByText('Closed')).toHaveLength(6)
  unmount()
  render(field({ value: { MO: 'never' } as unknown as WeekHoursValue }))
  expect(screen.getAllByText('Closed')).toHaveLength(7)
})

it('cannot be changed while it is disabled', () => {
  render(field({ defaultValue: { MO: [span('09:00', '17:00')] }, disabled: true }))
  expect(time('Monday, opens').disabled).toBe(true)
  expect(screen.queryByRole('button', { name: /Remove|Add|change/ })).toBeNull()
})

it('is a table to read, with today in words where the shop is, and not on a server', () => {
  vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
  // Still Monday in London, and Tuesday in Kolkata.
  vi.setSystemTime(new Date('2027-03-01T20:00:00Z'))
  const shop = field({
    readOnly: true,
    timeZone: 'Asia/Kolkata',
    value: { MO: [span('09:00', '12:00'), span('13:00', '17:00')], TU: [span('00:00', '00:00')] },
  })
  expect(renderToString(shop)).not.toMatch(/today|aria-current/)
  render(shop)
  const rows = within(screen.getByRole('table', { name: 'Shop' })).getAllByRole('row')
  expect(rows.map((row) => row.textContent).slice(0, 3)).toEqual([
    'Monday9:00 to 12:0013:00 to 17:00',
    'Tuesday todayAll day',
    'WednesdayClosed',
  ])
  expect(rows.map((row) => row.getAttribute('aria-current')).slice(0, 2)).toEqual([null, 'date'])
  expect(screen.queryByRole('button')).toBeNull()
  act(() => {
    vi.advanceTimersByTime(24 * 60 * 60 * 1000)
  })
  expect(rows[2]?.getAttribute('aria-current')).toBe('date')
})
