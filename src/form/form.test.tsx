import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useActionState, useState } from 'react'
import { createPortal, useFormStatus } from 'react-dom'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Calendar } from '../calendar'
import { DateRangeField } from '../date-range'
import { Field } from '../field'
import { RangeSlider } from '../range-slider'
import { Select } from '../select'
import { TagField } from '../tag-field'
import { Form, type FormErrors, type FormProps } from '.'

const email = () => screen.getByRole('textbox', { name: 'email' }) as HTMLInputElement
const place = () => screen.getByRole('textbox', { name: 'place' }) as HTMLInputElement
// Its words change with the work.
const button = (name: string | RegExp = /^(not )?sen[dt]/i) => screen.getByRole('button', { name })
const summary = () => screen.queryByRole('region')
const links = () => within(summary() as HTMLElement).queryAllByRole('link')

function deferred<T>() {
  let resolve = (_: T) => {}
  let reject = (_: unknown) => {}
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

const Signup = ({ children, ...rest }: FormProps) => (
  <Form {...rest}>
    {(errors) => (
      <>
        <Field label="email" name="email" required error={errors.email} />
        <Field label="place" name="place" error={errors.place} />
        {typeof children === 'function' ? children(errors) : children}
      </>
    )}
  </Form>
)

/** As a page does with a function that runs on its server. */
function Served({ answer }: { answer: (values: FormData) => Promise<FormErrors> }) {
  const [errors, act] = useActionState((_: FormErrors, values: FormData) => answer(values), {})
  return <Signup action={act} errors={errors} />
}

const Pending = () => <p>{useFormStatus().pending ? 'works' : 'rests'}</p>

/** Keeps the errors itself. */
function Keeping({ answers }: { answers: FormErrors[] }) {
  const [errors, setErrors] = useState<FormErrors>({})
  return <Signup errors={errors} onSubmit={async () => setErrors(answers.shift() ?? {})} />
}

describe('Form', () => {
  it('gives what was filled in, shows the work on its button and sends once', async () => {
    const work = deferred<undefined>()
    const send = vi.fn((_: FormData) => work.promise)
    render(<Signup onSubmit={send} />)
    await userEvent.type(email(), 'mira@post.example{Enter}')
    expect(button().getAttribute('aria-busy')).toBe('true')
    await userEvent.click(button())
    expect(send).toHaveBeenCalledTimes(1)
    expect([...(send.mock.lastCall?.[0] ?? [])]).toEqual([
      ['email', 'mira@post.example'],
      ['place', ''],
    ])
    await act(async () => work.resolve(undefined))
    expect(screen.getByRole('status').textContent).toBe('Sent')
    expect(email().value).toBe('mira@post.example')
    expect(summary()).toBeNull()
  })

  it('lists what the browser finds, with links to the fields, and takes the focus', async () => {
    const send = vi.fn()
    render(
      <Signup onSubmit={send}>
        <Select label="plan" name="plan" options={[{ value: 'a', label: 'A' }]} required />
      </Signup>,
    )
    await userEvent.click(button())
    expect(send).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(summary())
    expect(summary()?.getAttribute('aria-labelledby')).toBeTruthy()
    screen.getByRole('region', { name: '2 things to put right' })
    expect(links().map((link) => link.textContent?.split(':')[0])).toEqual(['email', 'plan'])
    expect(email().getAttribute('aria-invalid')).toBe('true')

    await userEvent.click(links()[0] as HTMLElement)
    expect(document.activeElement).toBe(email())
    await userEvent.click(links()[1] as HTMLElement)
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'plan' }))
  })

  it('shows an answer beside its field, marks a correction, and can send the same again', async () => {
    const send = vi.fn(async (): Promise<FormErrors> => ({ email: 'Taken.', place: undefined }))
    render(<Signup onSubmit={send} />)
    await userEvent.type(email(), 'a@b{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(summary()))
    expect(links().map((link) => link.textContent)).toEqual(['email: Taken.'])
    expect(email().value).toBe('a@b')
    expect(email().getAttribute('aria-invalid')).toBe('true')

    // The message is no reason to stop, because the answer can be another one now.
    await userEvent.click(button())
    expect(send).toHaveBeenCalledTimes(2)

    await userEvent.type(email(), 'c')
    screen.getByRole('region', { name: 'All of it changed. Send it again.' })
    expect(email().getAttribute('aria-invalid')).not.toBe('true')
    expect(within(summary() as HTMLElement).getByText('changed')).toBeTruthy()
    await userEvent.type(email(), '{Backspace}')
    screen.getByRole('region', { name: '1 thing to put right' })
    expect(email().getAttribute('aria-invalid')).toBe('true')
  })

  it('lets the field in which Enter was pressed check itself first', async () => {
    const send = vi.fn()
    render(
      <Form onSubmit={send}>
        <Field label="place" name="place" check={(v) => (v === 'x' ? 'Not x.' : undefined)} />
      </Form>,
    )
    await userEvent.type(place(), 'x{Enter}')
    expect(send).not.toHaveBeenCalled()
    expect(links().map((link) => link.textContent)).toEqual(['place: Not x.'])
    await userEvent.type(place(), 'y{Enter}')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('checks several fields together, and again while they are corrected', async () => {
    const send = vi.fn()
    const check = (values: FormData) =>
      values.get('email') === values.get('place') ? { place: 'Not the same.' } : undefined
    render(<Signup onSubmit={send} check={check} />)
    await userEvent.type(place(), 'a')
    await userEvent.type(email(), 'a{Enter}')
    expect(send).not.toHaveBeenCalled()
    expect(links().map((link) => link.textContent)).toEqual(['place: Not the same.'])
    // The other of the two is changed, and that puts it right as well.
    await userEvent.type(email(), 'b')
    expect(place().getAttribute('aria-invalid')).not.toBe('true')
    screen.getByRole('region', { name: 'All of it changed. Send it again.' })
    await userEvent.type(place(), 'b')
    expect(place().getAttribute('aria-invalid')).toBe('true')
    await userEvent.type(place(), 'c')
    expect(place().getAttribute('aria-invalid')).not.toBe('true')
    await userEvent.click(button())
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('does not call a correction right when it is still wrong', async () => {
    const check = (values: FormData) =>
      String(values.get('place')).length < 3 ? { place: 'Too short.' } : undefined
    render(<Signup onSubmit={() => undefined} check={check} />)
    await userEvent.type(email(), 'a')
    await userEvent.type(place(), 'a{Enter}')
    await userEvent.type(place(), 'b')
    expect(place().getAttribute('aria-invalid')).toBe('true')
    screen.getByRole('region', { name: '1 thing to put right' })
    await userEvent.type(place(), 'c')
    expect(place().getAttribute('aria-invalid')).not.toBe('true')
  })

  it('leaves the focus with someone who has gone on', async () => {
    const work = deferred<FormErrors>()
    render(<Signup onSubmit={() => work.promise} />)
    await userEvent.type(email(), 'a{Enter}')
    await userEvent.click(place())
    await act(async () => work.resolve({ email: 'Taken.' }))
    expect(links()).toHaveLength(1)
    expect(document.activeElement).toBe(place())
  })

  it('says that it could not be sent, keeps everything, and tries again', async () => {
    const error = new Error('no network')
    const send = vi.fn(async () => {})
    send.mockRejectedValueOnce(error)
    const onSubmitError = vi.fn()
    render(<Signup onSubmit={send} onSubmitError={onSubmitError} />)
    await userEvent.type(email(), 'a{Enter}')
    const said = await screen.findByText('It could not be sent. What you filled in is still here.')
    expect(said.getAttribute('aria-live')).toBe('polite')
    expect(onSubmitError).toHaveBeenCalledWith(error)
    expect(email().value).toBe('a')
    expect(document.activeElement).toBe(screen.getByRole('button'))
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sent'))
    expect(said.textContent).toBe('')
  })

  it('has a line for the form as a whole', async () => {
    render(<Signup onSubmit={() => ({ form: 'The list is closed.' })} />)
    await userEvent.type(email(), 'a{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(summary()))
    expect(summary()?.textContent).toContain('The list is closed.')
    expect(links()).toEqual([])
  })

  it('takes another button as well, with its name, and shows the work on its own', async () => {
    const send = vi.fn((_: FormData) => new Promise<void>(() => {}))
    render(
      <Signup onSubmit={send}>
        <button type="submit" name="as" value="draft">
          keep a draft
        </button>
      </Signup>,
    )
    await userEvent.click(button('keep a draft'))
    expect(document.activeElement).toBe(summary())
    await userEvent.type(email(), 'a')
    await userEvent.click(button('keep a draft'))
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.lastCall?.[0].get('as')).toBe('draft')
    expect(button().getAttribute('aria-busy')).toBe('true')
    await userEvent.click(button('keep a draft'))
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('lets the browser send a form that has only an action, when nothing is wrong', async () => {
    const arrived = vi.fn((event: Event) => {
      const stopped = event.defaultPrevented
      event.preventDefault()
      return stopped
    })
    document.addEventListener('submit', arrived)
    render(<Signup action="/signup" method="post" />)
    await userEvent.click(button())
    expect(arrived).toHaveLastReturnedWith(true)
    expect(document.activeElement).toBe(summary())
    await userEvent.type(email(), 'a{Enter}')
    expect(arrived).toHaveLastReturnedWith(false)
    document.removeEventListener('submit', arrived)
  })

  it('works before scripts do: the browser checks, and the errors of an answer are there', () => {
    const html = renderToString(
      <Signup
        action="/signup"
        method="post"
        onSubmit={() => undefined}
        errors={{ email: 'Taken.' }}
      />,
    )
    expect(html).toContain('action="/signup"')
    expect(html).not.toContain('noValidate')
    expect(html).not.toContain('novalidate')
    expect(html).toContain('1 thing to put right')
    expect(html.match(/Taken\./g)).toHaveLength(2)
  })

  it('shows errors that come from the page, also in an object that is always new', async () => {
    const page = (errors: FormErrors) => <Signup action="/signup" errors={{ ...errors }} />
    const { rerender } = render(page({ email: 'Taken.' }))
    expect(links().map((link) => link.textContent)).toEqual(['email: Taken.'])
    expect(document.activeElement).toBe(document.body)
    await userEvent.type(email(), 'a')
    rerender(page({ email: 'Taken.' }))
    expect(email().getAttribute('aria-invalid')).not.toBe('true')
    button().focus()
    rerender(page({ place: 'Too far.' }))
    expect(links().map((link) => link.textContent)).toEqual(['place: Too far.'])
    expect(document.activeElement).toBe(summary())
  })

  it('forgets what was wrong on reset, without losing the focus', async () => {
    const { container } = render(<Signup onSubmit={() => undefined} />)
    await userEvent.click(button())
    links()[0]?.focus()
    act(() => container.querySelector('form')?.reset())
    expect(summary()).toBeNull()
    expect(email().getAttribute('aria-invalid')).not.toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('button'))
  })

  it('leaves a form in a dialog that it opened alone', async () => {
    const send = vi.fn()
    const other = vi.fn()
    render(
      <Signup onSubmit={send}>
        {createPortal(
          <form onSubmit={other}>
            <button type="submit">other</button>
          </form>,
          document.body,
        )}
      </Signup>,
    )
    await userEvent.type(email(), 'a')
    await userEvent.click(button('other'))
    expect(other).toHaveBeenCalledTimes(1)
    expect(send).not.toHaveBeenCalled()
  })

  it('calls what the page listens to, once each', async () => {
    const on = { onInput: vi.fn(), onFocus: vi.fn(), onBlur: vi.fn(), onReset: vi.fn() }
    const { container } = render(<Signup {...on} onSubmit={() => undefined} />)
    act(() => email().focus())
    fireEvent.input(email(), { target: { value: 'a' } })
    act(() => email().blur())
    act(() => container.querySelector('form')?.reset())
    for (const handler of Object.values(on)) expect(handler).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['dates', 'Dates'],
    ['tags', 'Tags'],
    ['budget', 'Budget'],
  ])('puts an answer about %s beside it, also in a fieldset of the page', async (name, label) => {
    const days = [new Date(2027, 2, 1), new Date(2027, 2, 3)] as const
    render(
      <Form onSubmit={() => ({ [name]: 'Not that.' })}>
        {(errors) => (
          <fieldset>
            <legend>Trip</legend>
            <Field label="Name" name="who" error={errors.who} />
            <DateRangeField label="Dates" name="dates" defaultValue={days} error={errors.dates} />
            <TagField label="Tags" name="tags" defaultValue={['a', 'b']} error={errors.tags} />
            <RangeSlider label="Budget" name="budget" error={errors.budget} />
          </fieldset>
        )}
      </Form>,
    )
    await userEvent.click(button())
    await waitFor(() => expect(links()).toHaveLength(1))
    expect(links()[0]?.textContent).toMatch(new RegExp(`^${label}.*: Not that\\.$`))
    const beside = screen.getByText('Not that.', { selector: '.dw-field-error' })
    expect(beside.closest('fieldset > *')?.textContent).toContain(label)
  })

  it('tells fields of the page itself apart by their labels', async () => {
    render(
      <Form onSubmit={() => ({ b: 'Taken.', way: 'Closed.' })}>
        {(errors) => (
          <div>
            <label>
              A <input name="a" />
            </label>
            <label htmlFor="b">B</label>
            <input id="b" name="b" />
            <i>{errors.a}</i>
            <b>{errors.b}</b>
            <fieldset>
              <legend>Way</legend>
              <input type="radio" name="way" aria-label="sea" />
              <input type="radio" name="way" aria-label="land" />
            </fieldset>
          </div>
        )}
      </Form>,
    )
    await userEvent.click(button())
    await waitFor(() => expect(links()).toHaveLength(2))
    expect(links().map((link) => link.textContent)).toEqual(['B: Taken.', 'Way: Closed.'])
    expect(document.querySelector('b')?.textContent).toBe('Taken.')
    expect(document.querySelector('i')?.textContent).toBe('')
    await userEvent.click(links()[0] as HTMLElement)
    expect(document.activeElement?.id).toBe('b')
  })

  it('leads from an answer to where the value is chosen', async () => {
    const day = new Date(2027, 2, 10)
    render(
      <Form onSubmit={() => ({ stay: 'Full.' })}>
        {(errors) => <Calendar label="Stay" name="stay" defaultValue={day} error={errors.stay} />}
      </Form>,
    )
    await userEvent.click(button())
    await userEvent.click(await screen.findByRole('link'))
    expect(document.activeElement?.getAttribute('aria-label')).toContain('selected')
  })

  it('runs a function given as its action once, shows the work, and keeps what was typed', async () => {
    const works: ReturnType<typeof deferred<FormErrors>>[] = []
    const answer = vi.fn((_: FormData) => {
      const work = deferred<FormErrors>()
      works.push(work)
      return work.promise
    })
    const finish = (n: number, errors: FormErrors) => act(async () => works[n]?.resolve(errors))
    const { container } = render(<Served answer={answer} />)
    const reset = vi.fn()
    container.querySelector('form')?.addEventListener('reset', reset)
    await userEvent.type(email(), 'a')
    await userEvent.click(button())
    expect(button().getAttribute('aria-busy')).toBe('true')
    await userEvent.click(button())
    await userEvent.type(email(), '{Enter}')
    expect(answer).toHaveBeenCalledTimes(1)
    expect(answer.mock.lastCall?.[0].get('email')).toBe('a')
    await finish(0, { email: 'Taken.' })
    expect(links().map((link) => link.textContent)).toEqual(['email: Taken.'])
    expect(button(/^Not sent/).getAttribute('aria-busy')).toBeNull()

    // The same words again are another answer.
    await userEvent.type(email(), 'b')
    expect(email().getAttribute('aria-invalid')).not.toBe('true')
    await userEvent.type(email(), '{Enter}')
    await finish(1, { email: 'Taken.' })
    expect(email().getAttribute('aria-invalid')).toBe('true')
    screen.getByRole('region', { name: '1 thing to put right' })

    await userEvent.type(email(), 'c{Enter}')
    await finish(2, {})
    expect(summary()).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Sent')
    expect(email().value).toBe('abc')
    expect(reset).not.toHaveBeenCalled()
    expect(answer).toHaveBeenCalledTimes(3)
  })

  it('runs an action that has nothing to wait for, also from another button', async () => {
    const seen = vi.fn((_: FormData) => {})
    render(
      <Signup action={seen}>
        <button type="submit" name="as" value="draft">
          keep a draft
        </button>
      </Signup>,
    )
    await userEvent.type(email(), 'a')
    await userEvent.click(button('keep a draft'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Sent'))
    expect(seen.mock.calls.map(([values]) => values.get('as'))).toEqual(['draft'])
  })

  it('tells its fields that an action works, as React does', async () => {
    const work = deferred<void>()
    render(
      <Signup action={() => work.promise}>
        <Pending />
      </Signup>,
    )
    await userEvent.type(email(), 'a')
    await userEvent.click(button())
    expect(screen.getByText('works')).toBeTruthy()
    await act(async () => work.resolve())
    expect(screen.getByText('rests')).toBeTruthy()
  })

  it('takes new errors of the page for a new answer, also in the same words', async () => {
    render(<Keeping answers={[{ email: 'Taken.' }, { email: 'Taken.' }]} />)
    await userEvent.type(email(), 'a{Enter}')
    await waitFor(() => expect(links()).toHaveLength(1))
    await userEvent.type(email(), 'b')
    expect(email().getAttribute('aria-invalid')).not.toBe('true')
    await userEvent.type(email(), '{Enter}')
    await waitFor(() => expect(email().getAttribute('aria-invalid')).toBe('true'))
    await userEvent.type(email(), 'c{Enter}')
    await waitFor(() => expect(summary()).toBeNull())
  })

  it('finds a field that fails its own check before anybody has touched it', async () => {
    const send = vi.fn((_: FormData) => undefined)
    const slug = (value: string) => (/^[a-z]+$/.test(value) ? undefined : 'Only letters.')
    render(
      <Form onSubmit={send}>
        {(errors) => <Field label="place" name="place" check={slug} error={errors.place} />}
      </Form>,
    )
    // Nothing is said until then.
    expect(place().getAttribute('aria-invalid')).not.toBe('true')
    await userEvent.click(button())
    expect(send).not.toHaveBeenCalled()
    expect(links().map((link) => link.textContent)).toEqual(['place: Only letters.'])
    expect(place().getAttribute('aria-invalid')).toBe('true')
    await userEvent.type(place(), 'a')
    expect(place().getAttribute('aria-invalid')).not.toBe('true')
    await userEvent.type(place(), '1{Enter}')
    expect(send).not.toHaveBeenCalled()
    await userEvent.type(place(), '{Backspace}{Enter}')
    expect(send.mock.lastCall?.[0].get('place')).toBe('a')
  })
})

it('keeps a draft that is not finished', async () => {
  const send = vi.fn()
  render(
    <Form
      onSubmit={send}
      check={() => ({ email: 'Never good enough' })}
      actions={
        <button type="submit" name="as" value="draft" formNoValidate>
          keep a draft
        </button>
      }
    >
      <Field label="email" name="email" required />
    </Form>,
  )
  await userEvent.click(button())
  expect(send).not.toHaveBeenCalled()
  await userEvent.click(button('keep a draft'))
  expect(send).toHaveBeenCalledOnce()
  expect(send.mock.lastCall?.[0].get('as')).toBe('draft')
})
