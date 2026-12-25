import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { renderToString } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotwork } from '../look/provider'
import { descriptionOf } from '../test/description'
import { ColorField, type ColorFieldProps } from '.'

/** Reads one colour, as the canvas of a browser reads all of them. */
beforeAll(() => {
  const bytes = { teal: [0, 128, 128, 255] } as Record<string, number[]>
  const pixel = {
    fillStyle: '',
    clearRect: () => {},
    fillRect: () => {},
    getImageData: () => ({ data: bytes[pixel.fillStyle] ?? [0, 0, 0, 0] }),
  }
  const { getContext } = HTMLCanvasElement.prototype
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    return this.width === 1 ? pixel : null
  } as typeof getContext
})

const View = (props: Partial<ColorFieldProps>) => (
  <Dotwork locale="en-GB">
    <ColorField {...props} label="Ink" />
  </Dotwork>
)
const text = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Ink' })
const opener = () => screen.getByRole('button', { name: 'Choose a colour Ink' })
const slider = (name: string) => screen.getByRole<HTMLInputElement>('slider', { name })
const swatches = [
  { label: 'moss', color: '#335522' },
  { label: 'also moss', color: '#335522' },
  { label: 'sky', color: 'rgb(0 128 255)' },
]

describe('ColorField', () => {
  it('takes any colour that is typed when it is left, and writes it as hex', async () => {
    const change = vi.fn()
    render(<View defaultValue="#112233" onValueChange={change} />)
    await userEvent.clear(text())
    await userEvent.type(text(), 'teal')
    expect(change).not.toHaveBeenCalled()
    await userEvent.tab()
    expect(change.mock.calls).toEqual([['#008080']])
    expect(text().value).toBe('#008080')
    await userEvent.clear(text())
    await userEvent.type(text(), 'oklch(0.628 0.2577 29.23){Enter}')
    expect(change).toHaveBeenLastCalledWith('#ff0000')
    await userEvent.clear(text())
    await userEvent.tab()
    expect(change).toHaveBeenLastCalledWith('')
  })

  it('can write oklch, and reads what it is given in any form', () => {
    const { rerender } = render(<View value="#f00" format="oklch" />)
    expect(text().value).toBe('oklch(0.628 0.2577 29.23)')
    rerender(<View value="teal" />)
    expect(text().value).toBe('#008080')
  })

  it('keeps what is no colour, says so, and holds back a form', async () => {
    const send = vi.fn((_: FormData) => undefined)
    const change = vi.fn()
    render(
      <Form onSubmit={send}>
        <View name="ink" defaultValue="#112233" onValueChange={change} />
      </Form>,
    )
    await userEvent.clear(text())
    await userEvent.type(text(), 'tael')
    expect(text().getAttribute('aria-invalid')).toBeNull()
    await userEvent.keyboard('{Enter}')
    expect(send).not.toHaveBeenCalled()
    expect(change).not.toHaveBeenCalled()
    expect(text().value).toBe('tael')
    expect(text().getAttribute('aria-invalid')).toBe('true')
    expect(descriptionOf(text())).toMatch(/^This is no colour/)
    screen.getByRole('link', { name: /^Ink: This is no colour/ })

    await userEvent.clear(text())
    await userEvent.type(text(), 'teal{Enter}')
    expect(text().getAttribute('aria-invalid')).toBeNull()
    expect(send).toHaveBeenCalledTimes(1)
    expect([...(send.mock.lastCall?.[0] ?? [])]).toEqual([['ink', '#008080']])
  })

  it('offers its swatches first, each colour once, and shows which is chosen', async () => {
    const change = vi.fn()
    render(<View swatches={swatches} onValueChange={change} />)
    await userEvent.click(opener())
    const moss = await screen.findByRole('button', { name: 'moss' })
    await waitFor(() => expect(document.activeElement).toBe(moss))
    expect(screen.queryByRole('button', { name: 'also moss' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'sky' }))
    expect(change).toHaveBeenLastCalledWith('#0080ff')
    expect(screen.getByRole('button', { name: 'sky' }).getAttribute('aria-pressed')).toBe('true')
    expect(moss.getAttribute('aria-pressed')).toBe('false')
  })

  it('moves in its plane with arrows, and remembers the hue of a grey', async () => {
    const change = vi.fn()
    render(<View defaultValue="#0080ff" onValueChange={change} />)
    await userEvent.click(opener())
    act(() => slider('Saturation').focus())
    expect(slider('Saturation').value).toBe('100')
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(slider('Saturation').value).toBe('90')
    await userEvent.keyboard('{ArrowDown}')
    expect(slider('Brightness').value).toBe('99')
    await userEvent.keyboard('{Home}')
    expect(change).toHaveBeenLastCalledWith('#fcfcfc')
    expect(slider('Hue').value).toBe('210')
    act(() => slider('Hue').focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(slider('Hue').value).toBe('211')
    act(() => slider('Saturation').focus())
    await userEvent.keyboard('{End}{PageUp}')
    expect(change).toHaveBeenLastCalledWith('#007bff')
    const calls = change.mock.calls.length
    expect(fireEvent.keyDown(slider('Saturation'), { key: 'ArrowLeft', metaKey: true })).toBe(true)
    expect(change).toHaveBeenCalledTimes(calls)
  })

  it('stays where the page keeps it', async () => {
    const change = vi.fn()
    const { rerender } = render(<View value="#112233" onValueChange={change} />)
    await userEvent.clear(text())
    await userEvent.type(text(), 'teal')
    await userEvent.tab()
    expect(change).toHaveBeenCalledWith('#008080')
    expect(text().value).toBe('#112233')
    await userEvent.type(text(), 'nothing')
    rerender(<View value="#445566" onValueChange={change} />)
    expect(text().value).toBe('#445566')
    change.mockClear()
    await userEvent.clear(text())
    await userEvent.type(text(), 'rgb(68 85 102)')
    await userEvent.tab()
    expect(change).not.toHaveBeenCalled()
  })

  it('tells a form of a choice, and forgets what was typed on reset', async () => {
    const values: unknown[] = []
    const { container } = render(
      <form onInput={(event) => values.push(new FormData(event.currentTarget).get('ink'))}>
        <View name="ink" defaultValue="#112233" swatches={swatches} />
      </form>,
    )
    await userEvent.click(opener())
    await userEvent.click(await screen.findByRole('button', { name: 'moss' }))
    expect(values).toEqual(['#335522'])
    await userEvent.keyboard('{Escape}')
    await userEvent.clear(text())
    const form = container.querySelector('form')
    act(() => form?.reset())
    expect(text().value).toBe('#112233')
    // The value is still the first one, but the field shows something else.
    await userEvent.clear(text())
    await userEvent.type(text(), 'nothing')
    await userEvent.tab()
    expect(form?.checkValidity()).toBe(false)
    act(() => form?.reset())
    expect(text().value).toBe('#112233')
    expect(text().getAttribute('aria-invalid')).toBeNull()
    expect(form?.checkValidity()).toBe(true)
  })

  it('says how well the colour reads', () => {
    const { rerender } = render(<View value="#000" against="#fff" />)
    expect(descriptionOf(text())).toBe('Easy to read as text: 21 to 1.')
    // 4.48, which must not look like the 4.5 that is needed.
    rerender(<View value="#777777" against="#fff" />)
    expect(descriptionOf(text())).toBe('Only for large text and signs: 4.4 to 1.')
    rerender(<View value="" against="#fff" />)
    expect(descriptionOf(text())).toBe('')
  })

  it('leaves the ref, the handlers and the description of the page alone', async () => {
    const ref = createRef<HTMLInputElement>()
    const on = { onFocus: vi.fn(), onBlur: vi.fn(), onKeyDown: vi.fn() }
    render(<View ref={ref} {...on} aria-describedby="note" value="#000" against="#fff" />)
    expect(ref.current).toBe(text())
    await userEvent.type(text(), 'a')
    await userEvent.tab()
    expect(Object.values(on).map(({ mock }) => mock.calls.length)).toEqual([1, 1, 2])
    expect(text().getAttribute('aria-describedby')).toMatch(/^note /)
  })

  it('has its value in the page of a server, and nothing opens while disabled', async () => {
    expect(renderToString(<View value="teal" />)).toContain('value="teal"')
    render(<View value="#112233" name="ink" disabled />)
    await userEvent.click(opener())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.querySelector<HTMLInputElement>('input[name="ink"]')?.disabled).toBe(true)
  })

  it('does not take the Enter that ends a word of an input method', async () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    await userEvent.type(text(), '#112233')
    fireEvent.keyDown(text(), { key: 'Enter', isComposing: true })
    // Safari.
    fireEvent.keyDown(text(), { key: 'Enter', keyCode: 229 })
    expect(change).not.toHaveBeenCalled()
    fireEvent.keyDown(text(), { key: 'Enter' })
    expect(change).toHaveBeenCalledTimes(1)
  })

  it('stays where it was put in its plane when the colour cannot say so', async () => {
    render(<View defaultValue="#000000" />)
    await userEvent.click(opener())
    act(() => slider('Saturation').focus())
    await userEvent.keyboard('{End}')
    expect(text().value).toBe('#000000')
    expect(slider('Saturation').value).toBe('100')
  })
})
