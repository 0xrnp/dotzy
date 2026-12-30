import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotzy } from '../look/provider'
import { descriptionOf } from '../test/description'
import { type Recurrence, RecurrenceField, type RecurrenceFieldProps } from '.'

const TUESDAYS: Recurrence = {
  start: '2027-03-09',
  every: 2,
  unit: 'week',
  weekdays: ['TU'],
  end: { until: '2027-06-08' },
}
const View = ({
  language = 'en-GB',
  ...props
}: Partial<RecurrenceFieldProps> & { language?: string }) => (
  <Dotzy locale={language}>
    <RecurrenceField label="Backup" {...props} />
  </Dotzy>
)
const group = () => screen.getByRole('group', { name: 'Backup' })
const status = () => screen.getByRole('status').textContent
const box = (name: string) => within(group()).getByRole('combobox', { name })
const listed = () => screen.queryAllByRole('listitem').map((item) => item.textContent)
const sent = () => new FormData(document.querySelector('form') as HTMLFormElement).get('rule')

async function pick(name: string, option: string) {
  await userEvent.click(box(name))
  await userEvent.click(await screen.findByRole('option', { name: option }))
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
}

it('says in a sentence what was chosen, with the next dates', () => {
  render(<View value={TUESDAYS} description="Takes an hour." />)
  expect(status()).toBe('Every second week on Tuesday from 9 March 2027 until 8 June 2027.')
  expect(listed()).toEqual([
    'Tue, 9 Mar 2027',
    'Tue, 23 Mar 2027',
    'Tue, 6 Apr 2027',
    'Tue, 20 Apr 2027',
  ])
  expect(descriptionOf(group())).toBe(`${status()} Takes an hour.`)
})

it('writes names and dates in the language of the visitor', () => {
  const sentence = vi.fn(() => 'Alle zwei Wochen')
  render(<View value={TUESDAYS} language="de-DE" labels={{ sentence }} />)
  expect(status()).toBe('Alle zwei Wochen')
  expect(sentence).toHaveBeenLastCalledWith(
    expect.objectContaining({ weekdays: 'Dienstag', start: '9. März 2027' }),
  )
  const days = within(screen.getByRole('group', { name: 'On these days' })).getAllByRole('button')
  expect(days.map((day) => day.getAttribute('aria-label'))[0]).toBe('Montag')
})

it('begins the week as the visitor does, and keeps that in the rule', async () => {
  const onValueChange = vi.fn()
  render(<View language="en-US" start={new Date(2027, 2, 9)} onValueChange={onValueChange} />)
  expect(screen.queryByRole('list')).toBeNull()
  await pick('Repeats', 'Weekly')
  expect(onValueChange).toHaveBeenLastCalledWith({
    start: '2027-03-09',
    every: 1,
    unit: 'week',
    weekStart: 'SU',
  })
  const days = within(screen.getByRole('group', { name: 'On these days' })).getAllByRole('button')
  expect(days[0]?.getAttribute('aria-label')).toBe('Sunday')
  await userEvent.click(screen.getByRole('button', { name: 'Friday' }))
  expect(onValueChange.mock.lastCall?.[0].weekdays).toEqual(['TU', 'FR'])
  expect(status()).toBe('Every week on Tuesday and Friday from March 9, 2027.')
})

it('begins today when it is asked for the first time, and can be taken back', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2027, 4, 31, 23, 30) })
  try {
    const onValueChange = vi.fn()
    render(<View onValueChange={onValueChange} />)
    await pick('Repeats', 'Monthly')
    expect(onValueChange).toHaveBeenLastCalledWith({ start: '2027-05-31', every: 1, unit: 'month' })
    expect(status()).toBe('Every month on day 31, in months that have it, from 31 May 2027.')
    expect(listed()[1]).toBe('Sat, 31 Jul 2027')
    await pick('Repeats', 'Does not repeat')
    expect(onValueChange).toHaveBeenLastCalledWith(null)
    expect(status()).toBe('')
  } finally {
    vi.useRealTimers()
  }
})

it('goes from a day of the month to a weekday in it, and ends after some times', async () => {
  const onValueChange = vi.fn()
  render(
    <View
      defaultValue={{ start: '2027-03-09', every: 1, unit: 'month' }}
      onValueChange={onValueChange}
    />,
  )
  await pick('On', 'The second')
  expect(onValueChange.mock.lastCall?.[0].on).toEqual({ nth: 2, weekday: 'TU' })
  await pick('Weekday', 'Friday')
  await pick('Ends', 'After')
  await userEvent.click(screen.getByRole('button', { name: 'Times: decrease' }))
  expect(status()).toBe('Every month on the second Friday from 9 March 2027, 9 times.')
  await pick('Ends', 'On a day')
  // Where the tenth would have been.
  expect(onValueChange.mock.lastCall?.[0].end).toEqual({ until: '2027-12-10' })
})

it('keeps the number it had while another is typed', async () => {
  render(<View defaultValue={{ start: '2027-03-09', every: 3, unit: 'day' }} />)
  const apart = screen.getByRole('textbox', { name: 'Days apart' })
  await userEvent.clear(apart)
  expect(status()).toMatch(/^Every 3 days/)
  await userEvent.type(apart, '12')
  expect(status()).toMatch(/^Every 12 days/)
})

it.each([
  [{ ...TUESDAYS, weekdays: [] }, 'Choose at least one day of the week.'],
  [{ ...TUESDAYS, end: { until: '2027-01-01' } }, 'It ends before it starts.'],
  [
    { start: '2027-01-01', every: 1, unit: 'year', month: 2, on: { day: 30 } },
    'There is no such day, so it never happens.',
  ],
] satisfies [Recurrence, string][])(
  'says what is wrong, and stops the form',
  async (rule, words) => {
    const onSubmit = vi.fn()
    render(
      <Form onSubmit={onSubmit}>
        <View name="rule" defaultValue={rule} />
      </Form>,
    )
    expect(descriptionOf(group())).toBe(words)
    expect(screen.queryByRole('list')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('1 thing to put right')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  },
)

it('has to be chosen when required, and takes the focus', async () => {
  render(
    <Form>
      <View name="rule" required />
    </Form>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  const summary = await screen.findByText('1 thing to put right')
  expect(summary).toBeTruthy()
  await userEvent.click(screen.getByRole('link', { name: /Backup/ }))
  await waitFor(() => expect(document.activeElement).toBe(box('Repeats')))
  await userEvent.click(box('Repeats'))
  expect(screen.queryByRole('option', { name: 'Does not repeat' })).toBeNull()
})

it('is sent as JSON with the first day of the page, and goes back on reset', async () => {
  const onInput = vi.fn()
  const page = (start: Date) => (
    <form onInput={onInput}>
      <View name="rule" defaultValue={TUESDAYS} start={start} />
    </form>
  )
  const { rerender } = render(page(new Date(2027, 2, 16)))
  expect(JSON.parse(String(sent()))).toEqual({ ...TUESDAYS, start: '2027-03-16' })
  expect(screen.queryByRole('button', { name: /Starts/ })).toBeNull()
  rerender(page(new Date(2027, 2, 9)))
  expect(JSON.parse(String(sent()))).toEqual(TUESDAYS)
  expect(onInput).not.toHaveBeenCalled()
  await pick('Ends', 'Never')
  expect(onInput).toHaveBeenCalled()
  expect(JSON.parse(String(sent())).end).toBeUndefined()
  act(() => document.querySelector('form')?.reset())
  expect(JSON.parse(String(sent()))).toEqual(TUESDAYS)
})

it('says when a rule has ended, and lists what is left of an old one', () => {
  const { rerender } = render(<View value={TUESDAYS} nextFrom={new Date(2027, 5, 1)} />)
  expect(listed()).toEqual(['Tue, 1 Jun 2027'])
  rerender(<View value={TUESDAYS} nextFrom={new Date(2027, 5, 9)} />)
  expect(screen.getByText('It has ended.')).toBeTruthy()
  rerender(<View value={TUESDAYS} nextCount={0} />)
  expect(screen.queryByRole('list')).toBeNull()
})

it('cannot be used when disabled, and is not sent', () => {
  render(
    <form>
      <View name="rule" value={TUESDAYS} error="Wrong" disabled />
    </form>,
  )
  expect(sent()).toBeNull()
  expect(screen.queryByText('Wrong')).toBeNull()
  for (const button of within(group()).getAllByRole<HTMLButtonElement>('button'))
    expect(button.disabled || button.hasAttribute('data-disabled')).toBe(true)
})
