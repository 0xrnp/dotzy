import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useActionState, useState } from 'react'
import { createPortal } from 'react-dom'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Field } from '../field'
import type { FormErrors } from '../form'
import { Select } from '../select'
import { type FormStep, FormSteps, type FormStepsProps } from '.'

const steps: FormStep[] = [
  {
    id: 'you',
    label: 'you',
    title: 'Who is it for?',
    children: (errors) => <Field label="name" name="name" required error={errors.name} />,
  },
  {
    id: 'way',
    label: 'way',
    check: (values) => (values.get('town') === 'Bonn' ? { town: 'Too far.' } : undefined),
    children: (errors) => <Field label="town" name="town" required error={errors.town} />,
  },
  { id: 'end', label: 'end', children: <Field label="note" name="note" /> },
]
const View = (props: Partial<FormStepsProps>) => (
  <FormSteps label="order" steps={steps} {...props} />
)

function Page() {
  const [step, setStep] = useState('you')
  return (
    <>
      <button type="button" onClick={() => setStep('end')}>
        outside
      </button>
      <View step={step} />
    </>
  )
}

function Served({ answer }: { answer: () => Promise<FormErrors> }) {
  const [errors, act] = useActionState(answer, {})
  return <View steps={steps.slice(2)} action={act} errors={errors} />
}

const box = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name, hidden: true })
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const title = () => screen.getByRole('heading').textContent
const list = () => screen.getByRole('list', { name: 'order' })
const states = () =>
  within(list())
    .getAllByRole('listitem')
    .map((one) => one.getAttribute('data-state'))
const summary = () => screen.getByRole('region')

/** Two steps on, with the first two filled in. */
async function toTheEnd() {
  await userEvent.type(box('name'), 'Bo{Enter}')
  await userEvent.type(box('town'), 'Ulm{Enter}')
}
const asks = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))

// Two presses in one moment are taken for one. People need longer to read a step.
let now = 0
beforeEach(() => {
  vi.spyOn(performance, 'now').mockImplementation(() => {
    now += 1000
    return now
  })
})
afterEach(() => vi.restoreAllMocks())

describe('FormSteps', () => {
  it('shows one step, and checks it before the next', async () => {
    const send = vi.fn()
    render(<View onSubmit={send} />)
    expect(title()).toBe('Step 1 of 3: Who is it for?')
    expect(document.activeElement).toBe(document.body)
    await press('Next')
    expect(title()).toBe('Step 1 of 3: Who is it for?')
    expect(document.activeElement).toBe(summary())
    // Only what is on this step.
    expect(screen.getAllByRole('link')).toHaveLength(1)
    expect(states()).toEqual(['failed', 'waiting', 'waiting'])

    await userEvent.type(box('name'), 'Bo{Enter}')
    expect(title()).toBe('Step 2 of 3: way')
    expect(document.activeElement).toBe(screen.getByRole('heading'))
    expect(screen.queryByRole('region')).toBeNull()
    expect(states()).toEqual(['done', 'running', 'waiting'])
    expect(send).not.toHaveBeenCalled()
  })

  it('asks a step what is wrong with several fields', async () => {
    render(<View onSubmit={() => undefined} />)
    await userEvent.type(box('name'), 'Bo{Enter}')
    await userEvent.type(box('town'), 'Bonn{Enter}')
    expect(title()).toBe('Step 2 of 3: way')
    screen.getByRole('link', { name: 'town: Too far.' })
  })

  it('goes back without losing anything, and sends all of it', async () => {
    const send = vi.fn((_: FormData) => undefined)
    render(<View onSubmit={send} />)
    await toTheEnd()
    await userEvent.type(box('note'), 'Ring twice')
    await press('Back')
    expect(title()).toBe('Step 2 of 3: way')
    expect(box('town').value).toBe('Ulm')
    await press('you')
    expect(document.activeElement?.textContent).toBe('Step 1 of 3: Who is it for?')
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    await press('Next')
    await press('Next')
    expect(box('note').value).toBe('Ring twice')
    await press('Send')
    expect([...(send.mock.lastCall?.[0] ?? [])]).toEqual([
      ['name', 'Bo'],
      ['town', 'Ulm'],
      ['note', 'Ring twice'],
    ])
  })

  it('leads from the list of errors to a field of an earlier step', async () => {
    const send = vi.fn(() => ({ name: 'There is a Bo already.' }))
    render(<View onSubmit={send} />)
    await toTheEnd()
    await press('Send')
    expect(document.activeElement).toBe(summary())
    expect(title()).toBe('Step 3 of 3: end')
    expect(states()).toEqual(['failed', 'done', 'running'])
    // It was not taken, so it is still only here.
    expect(asks()).toBe(true)
    await userEvent.click(screen.getByRole('link', { name: 'name: There is a Bo already.' }))
    expect(title()).toBe('Step 1 of 3: Who is it for?')
    expect(document.activeElement).toBe(box('name'))
  })

  it('keeps in mind what is wrong with other steps when one is passed', async () => {
    const answer = { name: 'Taken.', town: 'Snowed in.' }
    render(<View onSubmit={() => answer} />)
    await toTheEnd()
    await press('Send')
    await userEvent.click(screen.getByRole('link', { name: 'name: Taken.' }))
    await userEvent.type(box('name'), 'b{Enter}')
    expect(title()).toBe('Step 2 of 3: way')
    expect(screen.getAllByRole('link').map((one) => one.textContent)).toEqual(['town: Snowed in.'])
  })

  it('checks every step again before it sends', async () => {
    const send = vi.fn()
    render(<View onSubmit={send} defaultStep="end" />)
    expect(title()).toBe('Step 3 of 3: end')
    await press('Send')
    expect(send).not.toHaveBeenCalled()
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('takes a double press for one', async () => {
    const send = vi.fn()
    render(<View onSubmit={send} steps={steps.slice(0, 1).concat(steps.slice(2))} />)
    await userEvent.type(box('name'), 'Bo')
    vi.spyOn(performance, 'now').mockReturnValue(now)
    await press('Next')
    await press('Send')
    expect(send).not.toHaveBeenCalled()
    vi.spyOn(performance, 'now').mockReturnValue(now + 600)
    await press('Send')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('asks before the page is left only while something is not sent', async () => {
    let finish = () => {}
    const send = () =>
      new Promise<void>((resolve) => {
        finish = resolve
      })
    render(<View onSubmit={send} defaultStep="end" steps={steps.slice(2)} />)
    expect(asks()).toBe(false)
    await userEvent.type(box('note'), 'a')
    expect(asks()).toBe(true)
    await press('Send')
    expect(asks()).toBe(true)
    await userEvent.type(box('note'), 'b')
    await act(async () => finish())
    // The b came after.
    expect(asks()).toBe(true)
    await press('Sent')
    await act(async () => finish())
    await waitFor(() => expect(asks()).toBe(false))
  })

  it('does not ask after a reset, when it leaves by itself, or when it should not', async () => {
    const stop = (event: Event) => event.preventDefault()
    const { container, rerender } = render(<View steps={steps.slice(2)} action="/order" />)
    await userEvent.type(box('note'), 'a')
    act(() => container.querySelector('form')?.reset())
    expect(asks()).toBe(false)
    await userEvent.type(box('note'), 'a')
    expect(asks()).toBe(true)
    window.addEventListener('submit', stop)
    await press('Send')
    window.removeEventListener('submit', stop)
    expect(asks()).toBe(false)
    rerender(<View steps={steps.slice(2)} askBeforeLeaving={false} />)
    await userEvent.type(box('note'), 'a')
    expect(asks()).toBe(false)
  })

  it('does not take a search in a layer for an answer', () => {
    const layer = createPortal(<input aria-label="search" />, document.body)
    render(<View steps={[{ id: 'a', label: 'a', children: layer }]} />)
    fireEvent.input(screen.getByRole('textbox', { name: 'search' }), { target: { value: 'x' } })
    expect(asks()).toBe(false)
  })

  it('starts again at the first step on reset', async () => {
    const { container } = render(<View onSubmit={() => undefined} />)
    await toTheEnd()
    act(() => container.querySelector('form')?.reset())
    expect(title()).toBe('Step 1 of 3: Who is it for?')
    expect(box('name').value).toBe('')
  })

  it('stays where the page keeps it, and follows it', async () => {
    const change = vi.fn()
    const { rerender } = render(<View step="way" onStepChange={change} />)
    await press('Back')
    expect(change.mock.calls).toEqual([['you']])
    expect(title()).toBe('Step 2 of 3: way')
    rerender(<View step="you" onStepChange={change} />)
    expect(document.activeElement?.textContent).toBe('Step 1 of 3: Who is it for?')
    rerender(<View step="nowhere" onStepChange={change} />)
    expect(title()).toBe('Step 1 of 3: Who is it for?')
  })

  it('leaves the focus with whoever is outside when the page changes the step', async () => {
    render(<Page />)
    await press('outside')
    expect(title()).toBe('Step 3 of 3: end')
    expect(document.activeElement?.textContent).toBe('outside')
  })

  it('goes on sending while someone looks back', async () => {
    let signal: AbortSignal | undefined
    const send = vi.fn((_: FormData, task: { signal: AbortSignal }) => {
      signal = task.signal
      return new Promise<void>(() => {})
    })
    render(<View onSubmit={send} />)
    await toTheEnd()
    await press('Send')
    await press('Back')
    expect(signal?.aborted).toBe(false)
  })

  it('has every step in the page of a server, and only the first to be seen', () => {
    const page = document.createElement('div')
    page.innerHTML = renderToString(<View action="/order" />)
    expect(page.querySelectorAll('section')).toHaveLength(3)
    expect(page.querySelectorAll('section[hidden]')).toHaveLength(2)
    // The first one to submit is the one that Enter presses.
    expect(page.querySelector('[type=submit]')?.textContent).toBe('Send')
  })

  it('has no step to go to without steps', () => {
    render(<View steps={[]} />)
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull()
  })

  it('stays at its step when the page prevents a reset', async () => {
    const { container } = render(
      <View onSubmit={() => undefined} onReset={(event) => event.preventDefault()} />,
    )
    await toTheEnd()
    act(() => container.querySelector('form')?.reset())
    expect(title()).toBe('Step 3 of 3: end')
    expect(asks()).toBe(true)
  })

  it('does not ask once a function given as its action has taken it', async () => {
    const answers: FormErrors[] = [{ note: 'Too short.' }, {}]
    render(<Served answer={async () => answers.shift() ?? {}} />)
    await userEvent.type(box('note'), 'a')
    await press('Send')
    await waitFor(() => expect(summary()).toBeTruthy())
    expect(asks()).toBe(true)
    await press(/^Not sent/)
    await waitFor(() => expect(asks()).toBe(false))
  })

  it('sends all of it from another button on any step', async () => {
    const send = vi.fn((_: FormData) => undefined)
    const draft = (
      <button type="submit" name="as" value="draft">
        keep a draft
      </button>
    )
    render(
      <View onSubmit={send} actions={draft} steps={steps.slice(0, 1).concat(steps.slice(2))} />,
    )
    await userEvent.type(box('name'), 'Bo')
    await press('keep a draft')
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.lastCall?.[0].get('as')).toBe('draft')
    expect(title()).toBe('Step 1 of 2: Who is it for?')
  })

  it('hears every check, also when a later one has nothing against the same field', async () => {
    const send = vi.fn()
    const strict: FormStep = {
      id: 'a',
      label: 'a',
      check: () => ({ note: 'Too short.' }),
    }
    const all = [strict, ...steps.slice(2)]
    render(
      <View onSubmit={send} steps={all} defaultStep="end" check={() => ({ note: undefined })} />,
    )
    await press('Send')
    expect(send).not.toHaveBeenCalled()
    screen.getByRole('link', { name: 'note: Too short.' })
  })

  it('asks for a choice as well, but not for a list that was only opened', async () => {
    const options = [
      { value: 'air', label: 'air' },
      { value: 'sea', label: 'sea' },
    ]
    const way = <Select label="way" name="way" options={options} />
    const { container } = render(<View steps={[{ id: 'a', label: 'a', children: way }]} />)
    const choose = async (name: string) => {
      await userEvent.click(screen.getByRole('combobox', { name: 'way' }))
      await userEvent.click(await screen.findByRole('option', { name }))
      await waitFor(() => expect(screen.queryByRole('option')).toBeNull())
    }
    await userEvent.click(screen.getByRole('combobox', { name: 'way' }))
    await userEvent.keyboard('{Escape}')
    expect(asks()).toBe(false)
    await choose('sea')
    await waitFor(() => expect(asks()).toBe(true))
    act(() => container.querySelector('form')?.reset())
    expect(asks()).toBe(false)
  })
})
