import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { descriptionOf } from '../test/description'
import { type Signature, SignaturePad, type SignaturePadProps } from '.'

const size = { width: 400, height: 160 }
beforeEach(() => {
  Object.assign(size, { width: 400, height: 160 })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(100, 50, size.width, size.height),
  )
  HTMLElement.prototype.setPointerCapture = () => {}
})

const View = (props: Partial<SignaturePadProps>) => <SignaturePad label="Received by" {...props} />
const pad = () => document.querySelector('.dz-signature-pad') as HTMLElement
const at = (x: number, y: number, more = {}) => ({
  clientX: 100 + x,
  clientY: 50 + y,
  pointerId: 1,
  button: 0,
  pointerType: 'touch',
  ...more,
})
const draw = (points: [number, number][], more = {}) => {
  const [[x, y] = [0, 0], ...rest] = points
  fireEvent.pointerDown(pad(), at(x, y, more))
  for (const [a, b] of rest) fireEvent.pointerMove(pad(), at(a, b, more))
  fireEvent.pointerUp(pad(), at(0, 0, more))
}
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const says = () => document.querySelector('[role="status"].dz-signature-state')?.textContent
const strokesOf = (value: Signature | null | undefined) =>
  value?.kind === 'drawn' ? value.strokes : undefined

describe('SignaturePad', () => {
  it('takes strokes, also one that leaves the pad, and a tap as a dot', () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    expect(says()).toBe('Not signed')
    draw([[20, 80], [120, -60], [200, 90]]) // biome-ignore format: short
    expect(says()).toBe('Signed')
    draw([[300, 30]])
    expect(change).toHaveBeenCalledTimes(2)
    expect(change.mock.lastCall?.[0]).toEqual({
      kind: 'drawn',
      width: 400,
      height: 160,
      strokes: [[[20, 80], [120, -60], [200, 90]], [[300, 30]]], // biome-ignore format: short
    })
  })

  it('ignores a second finger and other buttons, and lets a pen take over from a hand', () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    fireEvent.pointerDown(pad(), at(10, 10, { button: 2 }))
    fireEvent.pointerUp(pad(), at(10, 10, { button: 2 }))
    expect(change).not.toHaveBeenCalled()
    fireEvent.pointerDown(pad(), at(10, 10))
    fireEvent.pointerDown(pad(), at(300, 100, { pointerId: 2 }))
    fireEvent.pointerUp(pad(), at(300, 100, { pointerId: 2 }))
    expect(change).not.toHaveBeenCalled()
    draw([[50, 50]], { pointerId: 3, pointerType: 'pen', pressure: 0.8 })
    fireEvent.pointerUp(pad(), at(10, 10))
    expect(change).toHaveBeenCalledTimes(1)
    expect(strokesOf(change.mock.lastCall?.[0])).toEqual([[[50, 50, 0.8]]])
  })

  it('takes the points between two events', () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    fireEvent.pointerDown(pad(), at(0, 0))
    const move = new PointerEvent('pointermove', { ...at(200, 0), bubbles: true })
    const between = new PointerEvent('pointermove', at(100, 90))
    Object.assign(move, { getCoalescedEvents: () => [between, move] })
    fireEvent(pad(), move)
    fireEvent.pointerUp(pad(), at(0, 0))
    expect(strokesOf(change.mock.lastCall?.[0])).toEqual([[[0, 0], [100, 90], [200, 0]]]) // biome-ignore format: short
  })

  it('goes on in the same proportions after the page is resized', () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    draw([[100, 80]])
    Object.assign(size, { width: 200, height: 80 })
    draw([[100, 40]])
    expect(change.mock.lastCall?.[0]).toMatchObject({ width: 400, strokes: [[[100, 80]], [[200, 80]]] }) // biome-ignore format: short
  })

  it('takes back the last stroke, and brings back what was cleared', async () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    draw([[10, 10]])
    draw([[20, 20]])
    await press('Undo')
    expect(strokesOf(change.mock.lastCall?.[0])).toEqual([[[10, 10]]])
    draw([[30, 30]])
    await press('Clear')
    expect(change).toHaveBeenLastCalledWith(null)
    expect(says()).toBe('Not signed')
    // The focus is still on the button, which now does the opposite.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Restore' }))
    await userEvent.keyboard('{Enter}')
    expect(strokesOf(change.mock.lastCall?.[0])).toHaveLength(2)
    await press('Undo')
    await press('Undo')
    expect(change).toHaveBeenLastCalledWith(null)
    expect(screen.getByRole('button', { name: 'Undo' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('can be signed with the keyboard alone, and keeps the drawing meanwhile', async () => {
    const change = vi.fn()
    render(<View onValueChange={change} required description="For three boxes." />)
    const group = screen.getByRole('group', { name: 'Received by' })
    expect(descriptionOf(group)).toBe('Not signed required For three boxes.')
    draw([[10, 10]])
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Your name' })
    expect(document.activeElement).toBe(field)
    expect(change).toHaveBeenLastCalledWith(null)
    await userEvent.keyboard(' Ida Holm ')
    expect(field.value).toBe(' Ida Holm ')
    expect(change).toHaveBeenLastCalledWith({ kind: 'typed', name: 'Ida Holm' })
    expect(document.querySelector('.dz-signature-letters')?.textContent).toBe('Ida Holm')
    expect(says()).toBe('Signed')
    await press('Draw instead')
    expect(strokesOf(change.mock.lastCall?.[0])).toEqual([[[10, 10]]])
    await press('Type instead')
    expect(change).toHaveBeenLastCalledWith({ kind: 'typed', name: 'Ida Holm' })
    await userEvent.clear(screen.getByRole('textbox'))
    expect(says()).toBe('Not signed')
    expect(screen.getByRole('textbox')).toBeTruthy()
  })

  it('stays where the page keeps it, and forgets what was cleared when the page goes on', async () => {
    const change = vi.fn()
    const first: Signature = { kind: 'typed', name: 'Ida' }
    const { rerender } = render(<View value={first} onValueChange={change} />)
    await userEvent.type(screen.getByRole('textbox'), 'x')
    expect(change).toHaveBeenLastCalledWith({ kind: 'typed', name: 'Idax' })
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Ida')
    await press('Clear')
    rerender(<View value={null} onValueChange={change} />)
    expect(screen.getByRole('button', { name: 'Restore' })).toBeTruthy()
    rerender(<View value={{ kind: 'typed', name: 'Bo' }} onValueChange={change} />)
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('Bo')
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull()
  })

  it('counts in a form: held back while missing, sent as JSON, taken back on reset', async () => {
    const send = vi.fn((_: FormData) => undefined)
    const { container } = render(
      <Form onSubmit={send}>
        <View name="signature" required />
      </Form>,
    )
    await press('Send')
    expect(send).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('link', { name: /^Received by: / }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Type instead' }))
    draw([[10, 10]])
    // The form hears of it like of anything that is typed.
    expect(await screen.findByText('changed')).toBeTruthy()
    await press('Not sent, try again')
    const sent = String(send.mock.lastCall?.[0].get('signature'))
    expect(strokesOf(JSON.parse(sent))).toEqual([[[10, 10]]])

    await press('Clear')
    fireEvent.pointerDown(pad(), at(30, 30))
    act(() => container.querySelector('form')?.reset())
    fireEvent.pointerUp(pad(), at(30, 30))
    expect(says()).toBe('Not signed')
    expect(screen.getByRole('button', { name: 'Clear' }).getAttribute('aria-disabled')).toBe('true')
  })

  it('does nothing while disabled, and drops a stroke that was going on', () => {
    const change = vi.fn()
    const { rerender } = render(<View onValueChange={change} />)
    fireEvent.pointerDown(pad(), at(10, 10))
    rerender(<View onValueChange={change} disabled error="Sign here." />)
    fireEvent.pointerUp(pad(), at(10, 10))
    draw([[10, 10]])
    expect(change).not.toHaveBeenCalled()
    expect(screen.queryByText('Sign here.')).toBeNull()
    for (const button of screen.getAllByRole('button')) {
      expect((button as HTMLButtonElement).disabled).toBe(true)
    }
  })

  it('shows a stored signature from a server, and nothing for one that is broken', () => {
    const stored: Signature = { ...size, kind: 'drawn', strokes: [[[1, 2], [3, 4]]] } // biome-ignore format: short
    expect(renderToString(<View value={stored} />)).toContain('M1 2C')
    render(<View value={{ kind: 'drawn', width: 0, height: 0, strokes: [] }} error="Missing." />)
    expect(says()).toBe('Not signed')
    expect(descriptionOf(screen.getByRole('group'))).toBe('Not signed Missing.')
  })
})
