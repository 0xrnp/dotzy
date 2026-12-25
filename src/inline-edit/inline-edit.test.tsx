import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Dialog } from '../dialog'
import { Form } from '../form'
import { Dotwork } from '../look/provider'
import { descriptionOf } from '../test/description'
import { InlineEdit, type InlineEditProps } from '.'

const View = (props: Partial<InlineEditProps>) => (
  <Dotwork locale="en-GB">
    <InlineEdit defaultValue="Rye" {...props} label="Title" />
    <button type="button">elsewhere</button>
  </Dotwork>
)
const still = (value = 'Rye') => screen.getByRole('button', { name: `Title ${value}` })
const field = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Title' })
const isOpen = () => screen.queryByRole('textbox') !== null
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
async function change(text: string) {
  await userEvent.click(still())
  await userEvent.clear(field())
  await userEvent.type(field(), text)
}

function deferred<T>() {
  let resolve = (_: T) => {}
  const promise = new Promise<T>((yes) => {
    resolve = yes
  })
  return { promise, resolve }
}

describe('InlineEdit', () => {
  it('turns into a field, and Enter saves', async () => {
    const save = vi.fn()
    render(<View onValueChange={save} />)
    expect(descriptionOf(still())).toBe('Press to change it')
    await userEvent.click(still())
    expect(document.activeElement).toBe(field())
    expect(field().selectionStart).toBe(3)
    await userEvent.keyboard(' bread')
    expect(save).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(save.mock.calls).toEqual([['Rye bread']])
    expect(isOpen()).toBe(false)
    expect(document.activeElement).toBe(still('Rye bread'))
    expect(screen.getByRole('status').textContent).toBe('Saved')
  })

  it('goes back with Escape and with its button, and saves nothing', async () => {
    const save = vi.fn()
    render(<View onValueChange={save} />)
    await change('Oat')
    await userEvent.keyboard('{Escape}')
    expect(document.activeElement).toBe(still())
    await change('Oat')
    // Some browsers give a pressed button no focus, and leaving the field would save.
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: 'Go back' }))).toBe(false)
    await press('Go back')
    expect(document.activeElement).toBe(still())
    // Nothing is changed, so there is nothing to save.
    await userEvent.click(still())
    await userEvent.keyboard('{Enter}')
    expect(isOpen()).toBe(false)
    expect(save).not.toHaveBeenCalled()
  })

  it('leaves the keys of an input method alone', async () => {
    render(<View />)
    await change('スープ')
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true })
    fireEvent.keyDown(field(), { key: 'Escape', isComposing: true })
    // Safari.
    fireEvent.keyDown(field(), { key: 'Enter', keyCode: 229 })
    fireEvent.keyDown(field(), { key: 'Escape', keyCode: 229 })
    expect(field().value).toBe('スープ')
  })

  it('saves when it is left, and leaves the focus where it went', async () => {
    const save = vi.fn()
    render(<View onValueChange={save} />)
    await change('Oat')
    await userEvent.tab()
    expect(isOpen()).toBe(true)
    await press('elsewhere')
    expect(save.mock.calls).toEqual([['Oat']])
    expect(document.activeElement?.textContent).toBe('elsewhere')
  })

  it('stays open while another window has the focus', async () => {
    const save = vi.fn()
    render(<View onValueChange={save} />)
    await change('Oat')
    fireEvent.focusOut(field())
    expect(isOpen()).toBe(true)
    expect(save).not.toHaveBeenCalled()
  })

  it('waits for the save, and saves once', async () => {
    const answer = deferred<undefined>()
    const save = vi.fn(() => answer.promise)
    const changed = vi.fn()
    render(<View onSave={save} onValueChange={changed} />)
    await change('Oat')
    await userEvent.keyboard('{Enter}{Enter}{Escape}')
    await press('Save')
    expect(save).toHaveBeenCalledTimes(1)
    expect(field().readOnly).toBe(true)
    expect(changed).not.toHaveBeenCalled()
    await act(async () => answer.resolve(undefined))
    expect(changed.mock.calls).toEqual([['Oat']])
    expect(document.activeElement).toBe(still('Oat'))
  })

  it('keeps the text of a save that failed, to try again', async () => {
    const failure = new Error('offline')
    const save = vi.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce(undefined)
    const failed = vi.fn()
    render(<View onSave={save} onSaveError={failed} />)
    await change('Oat')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(field().getAttribute('aria-invalid')).toBe('true'))
    expect(failed.mock.calls).toEqual([[failure]])
    expect(field().value).toBe('Oat')
    expect(document.activeElement).toBe(field())
    expect(descriptionOf(field())).toContain('Your text is still here.')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(still('Oat')).toBeTruthy())
  })

  it('does not take the focus back when a save fails after it was left', async () => {
    const answer = deferred<string>()
    render(<View onSave={() => answer.promise} />)
    await change('Oat')
    await press('elsewhere')
    await act(async () => answer.resolve('Taken.'))
    expect(field().value).toBe('Oat')
    screen.getByText('Taken.')
    expect(document.activeElement?.textContent).toBe('elsewhere')
  })

  it('refuses what is empty or fails its check', async () => {
    const save = vi.fn()
    render(
      <View required check={(text) => (text === 'No' ? 'Not that.' : undefined)} onSave={save} />,
    )
    await change(' {Enter}')
    expect(descriptionOf(field())).toContain('This cannot be empty.')
    await userEvent.clear(field())
    expect(field().getAttribute('aria-invalid')).toBeNull()
    await userEvent.type(field(), 'No{Enter}')
    expect(descriptionOf(field())).toContain('Not that.')
    expect(save).not.toHaveBeenCalled()
  })

  it('makes one line of several', async () => {
    render(<View />)
    await userEvent.click(still())
    fireEvent.change(field(), { target: { value: 'Rye \n  and\r\noat' } })
    expect(field().value).toBe('Rye and oat')
  })

  it('stays where the page keeps it', async () => {
    const save = vi.fn()
    const { rerender } = render(<View value="Rye" onValueChange={save} />)
    await change('Oat{Enter}')
    expect(save).toHaveBeenCalledWith('Oat')
    expect(still('Rye')).toBeTruthy()
    // What is being typed is not lost to a new value.
    await change('Oat')
    rerender(<View value="Spelt" onValueChange={save} />)
    expect(field().value).toBe('Oat')
  })

  it('submits what is saved, tells the form, and goes back on reset', async () => {
    const heard = vi.fn()
    const sent = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
    const { container } = render(
      <form
        onSubmit={sent}
        onInput={(event) => {
          if (!(event.target instanceof HTMLTextAreaElement)) {
            heard(new FormData(event.currentTarget).get('title'))
          }
        }}
      >
        <View name="title" />
      </form>,
    )
    await change('Oat')
    expect(heard).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(sent).not.toHaveBeenCalled()
    expect(heard.mock.calls).toEqual([['Oat']])
    await userEvent.click(still('Oat'))
    act(() => container.querySelector('form')?.reset())
    expect(isOpen()).toBe(false)
    expect(still('Rye')).toBeTruthy()
  })

  it('stops a save that is on its way when the form is reset or it is removed', async () => {
    const signals: AbortSignal[] = []
    const answer = deferred<undefined>()
    const save = (_: string, { signal }: { signal: AbortSignal }) => {
      signals.push(signal)
      return answer.promise
    }
    const { container, unmount } = render(
      <form>
        <View onSave={save} />
      </form>,
    )
    await change('Oat{Enter}')
    act(() => container.querySelector('form')?.reset())
    expect(signals[0]?.aborted).toBe(true)
    await change('Oat{Enter}')
    unmount()
    expect(signals[1]?.aborted).toBe(true)
  })

  it('does not let a form go with a text that was refused', async () => {
    const send = vi.fn((_: FormData) => undefined)
    render(
      <Form onSubmit={send}>
        <View name="title" check={(text) => (text === 'No' ? 'Not that.' : undefined)} />
      </Form>,
    )
    await change('No')
    await press('Send')
    expect(send).not.toHaveBeenCalled()
    expect(field().form?.checkValidity()).toBe(false)
    await userEvent.click(screen.getByRole('link', { name: 'Title: Not that.' }))
    expect(document.activeElement).toBe(field())
  })

  it('closes itself with Escape, and not the dialog around it', async () => {
    const close = vi.fn()
    render(
      <Dialog open onOpenChange={close} title="Recipe">
        <View />
      </Dialog>,
    )
    await change('Oat')
    await userEvent.keyboard('{Escape}')
    expect(isOpen()).toBe(false)
    expect(close).not.toHaveBeenCalled()
  })

  it('can be a heading, and cannot be changed while it is disabled', () => {
    const { rerender } = render(<View headingLevel={2} style={{ fontSize: 40 }} error="Odd." />)
    // The message keeps its own size.
    expect(screen.getByText('Odd.').closest('[style*="40px"]')).toBeNull()
    expect(still().closest('[style*="40px"]')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2 }).contains(still())).toBe(true)
    rerender(<View disabled error="No." />)
    expect(screen.queryByRole('button', { name: /Rye/ })).toBeNull()
    expect(screen.queryByText('No.')).toBeNull()
    expect(screen.getByText('Rye')).toBeTruthy()
  })

  it('has its text in the page of a server, and the handlers of the page on the field', async () => {
    expect(renderToString(<View />)).toContain('Rye')
    const on = { onFocus: vi.fn(), onBlur: vi.fn(), onKeyDown: vi.fn() }
    render(<View {...on} />)
    await userEvent.click(still())
    await userEvent.keyboard('a')
    await press('elsewhere')
    expect(Object.values(on).map(({ mock }) => mock.calls.length)).toEqual([1, 1, 1])
  })

  it('holds a form back while it saves', async () => {
    const answer = deferred<undefined>()
    const send = vi.fn((_: FormData) => undefined)
    render(
      <Form onSubmit={send}>
        <View name="title" onSave={() => answer.promise} />
      </Form>,
    )
    await change('Oat')
    await press('Send')
    expect(send).not.toHaveBeenCalled()
    screen.getByRole('link', { name: 'Title: This is still being saved.' })
    await act(async () => answer.resolve(undefined))
    screen.getByRole('region', { name: 'All of it changed. Send it again.' })
    await userEvent.click(screen.getByRole('button', { name: /^Not sent/ }))
    expect(send.mock.lastCall?.[0].get('title')).toBe('Oat')
  })

  it('is described by its help, its error and the page while it is closed', () => {
    const page = (error?: string) => (
      <>
        <p id="note">Public.</p>
        <View description="One line." error={error} aria-describedby="note" />
      </>
    )
    const { rerender } = render(page())
    expect(descriptionOf(still())).toBe('Public. Press to change it One line.')
    rerender(page('Taken.'))
    expect(descriptionOf(still())).toBe('Public. Press to change it Taken.')
  })
})
