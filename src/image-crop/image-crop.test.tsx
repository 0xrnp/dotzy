import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotzy } from '../look/provider'
import { descriptionOf } from '../test/description'
import { type CropArea, ImageCrop, type ImageCropProps } from '.'

const size = { width: 1000, height: 500 }
beforeEach(() => {
  Object.assign(size, { width: 1000, height: 500 })
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockImplementation(() => size.width)
  vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockImplementation(() => size.height)
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
  // The picture is shown at a fifth of its size.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(40, 20, 200, 100),
  )
  Element.prototype.setPointerCapture = () => {}
})

const View = (props: Partial<ImageCropProps>) => (
  <Dotzy locale="en-GB">
    <ImageCrop label="Your picture" src="/bay.png" alt="A bay" {...props} />
  </Dotzy>
)
const image = () => screen.getByRole('img', { hidden: true })
const load = () => fireEvent.load(image())
const slider = (name: string) => screen.getByRole<HTMLInputElement>('slider', { name })
const says = (name: string) => slider(name).getAttribute('aria-valuetext')
const area = () => document.querySelector('.dz-crop-area') as HTMLElement
const drag = (part: Element, x: number, y: number) => {
  const at = (clientX: number, clientY: number) => ({
    clientX,
    clientY,
    pointerId: 1,
    button: 0,
    buttons: 1,
  })
  fireEvent.pointerDown(part, at(100, 60))
  fireEvent.pointerMove(part, at(100 + x, 60 + y))
  const during = area().dataset.held
  fireEvent.pointerUp(part, at(100 + x, 60 + y))
  return during
}
const part: CropArea = { x: 0.2, y: 0.1, width: 0.5, height: 0.4 }

describe('ImageCrop', () => {
  it('begins with the largest part once the picture is there, and tells the page', () => {
    const change = vi.fn()
    render(<View aspect={1} onValueChange={change} />)
    expect(screen.queryByRole('slider')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading the picture')
    load()
    expect(change.mock.calls).toEqual([[{ x: 0.25, y: 0, width: 0.5, height: 1 }]])
    expect(says('Chosen part')).toBe('left 25%, top 0%, 50% wide, 100% high')
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('keeps a part that fits to itself, and corrects one that does not', () => {
    const change = vi.fn()
    const { rerender } = render(<View value={part} onValueChange={change} />)
    load()
    expect(change).not.toHaveBeenCalled()
    rerender(<View value={part} aspect={1} onValueChange={change} />)
    expect(change).toHaveBeenCalledTimes(1)
    expect(change).toHaveBeenLastCalledWith({ x: 0.35, y: 0.1, width: 0.2, height: 0.4 })
    // A page that does not take it is not asked again and again.
    rerender(<View value={{ ...part }} aspect={1} onValueChange={change} />)
    expect(change).toHaveBeenCalledTimes(1)
  })

  it('moves and resizes with keys, each corner by itself', async () => {
    const change = vi.fn()
    render(<View defaultValue={part} onValueChange={change} />)
    load()
    await userEvent.tab()
    expect(document.activeElement).toBe(slider('Chosen part'))
    await userEvent.keyboard('{ArrowRight}{ArrowDown}{Shift>}{ArrowDown}{/Shift}')
    expect(change).toHaveBeenLastCalledWith({ ...part, x: 0.21, y: 0.21 })
    await userEvent.tab()
    expect(document.activeElement).toBe(slider('Top left corner'))
    expect(says('Top left corner')).toBe('left 21%, top 21%')
    await userEvent.keyboard('{ArrowLeft}{Shift>}{ArrowUp}{ArrowUp}{ArrowUp}{/Shift}')
    expect(says('Top left corner')).toBe('left 20%, top 0%')
    expect(says('Bottom right corner')).toBe('left 71%, top 61%')
    act(() => slider('Bottom right corner').focus())
    await userEvent.keyboard('{Shift>}{ArrowRight>9/}{/Shift}')
    expect(says('Bottom right corner')).toBe('left 100%, top 61%')
    // Other keys are left to the browser.
    expect(fireEvent.keyDown(slider('Chosen part'), { key: 'ArrowLeft', metaKey: true })).toBe(true)
  })

  it('keeps its shape with keys, and follows a screen reader that sets the slider', async () => {
    render(<View aspect={2} defaultValue={{ x: 0.2, y: 0.2, width: 0.4, height: 0.4 }} />)
    load()
    act(() => slider('Bottom left corner').focus())
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(says('Bottom left corner')).toBe('left 10%, top 70%')
    expect(says('Top right corner')).toBe('left 60%, top 20%')
    await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}')
    expect(says('Bottom left corner')).toBe('left 20%, top 60%')
    fireEvent.change(slider('Chosen part'), { target: { value: '30' } })
    expect(says('Chosen part')).toBe('left 30%, top 20%, 40% wide, 40% high')
  })

  it('is dragged at the size that it is shown, and has lines only meanwhile', () => {
    const change = vi.fn()
    render(<View defaultValue={part} onValueChange={change} />)
    load()
    expect(drag(area(), 20, 10)).toBe('true')
    expect(change).toHaveBeenLastCalledWith({ ...part, x: 0.3, y: 0.2 })
    expect(document.activeElement).toBe(slider('Chosen part'))
    expect(area().dataset.held).toBeUndefined()
    drag(slider('Bottom right corner').parentElement as Element, -500, -500)
    const { x, y, width, height } = change.mock.lastCall?.[0] ?? {}
    expect([x, y]).toEqual([0.3, 0.2])
    expect(Math.min(width, height)).toBeGreaterThan(0)
    expect(document.activeElement).toBe(slider('Bottom right corner'))
    const right = document.querySelector('.dz-crop-edge[data-x="1"]') as Element
    drag(right, 500, 500)
    expect(change.mock.lastCall?.[0]).toMatchObject({ x: 0.3, y: 0.2, height })
    expect(change.mock.lastCall?.[0].width).toBeCloseTo(0.7)
  })

  it('ends a drag whose end nobody told, and goes back when its form is reset', () => {
    const change = vi.fn()
    const { container } = render(
      <form>
        <View defaultValue={part} onValueChange={change} />
      </form>,
    )
    load()
    const at = { clientX: 100, clientY: 60, pointerId: 1, button: 0, buttons: 1 }
    fireEvent.pointerDown(area(), at)
    fireEvent.pointerMove(area(), { ...at, clientX: 120, buttons: 0 })
    expect(change).not.toHaveBeenCalled()
    expect(area().dataset.held).toBeUndefined()
    drag(area(), 20, 0)
    expect(says('Chosen part')).toMatch(/^left 30%/)
    act(() => container.querySelector('form')?.reset())
    expect(says('Chosen part')).toMatch(/^left 20%/)
  })

  it('says when a picture cannot be loaded, and begins again with another', () => {
    const change = vi.fn()
    const { rerender } = render(<View onValueChange={change} />)
    fireEvent.error(image())
    expect(screen.getByRole('status').textContent).toBe('This picture cannot be shown.')
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(<View src="/hill.png" onValueChange={change} />)
    expect(screen.getByRole('status').textContent).toBe('Loading the picture')
    load()
    drag(slider('Top left corner').parentElement as Element, 50, 50)
    expect(says('Top left corner')).toBe('left 25%, top 50%')
    rerender(<View src="/lake.png" onValueChange={change} />)
    load()
    expect(says('Top left corner')).toBe('left 0%, top 0%')
    expect(change).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 1, height: 1 })
    rerender(<View src="" onValueChange={change} />)
    expect(screen.getByRole('status').textContent).toBe('No picture yet')
  })

  it('keeps a part that was chosen before the picture had an address', () => {
    const onValueChange = vi.fn()
    const { rerender } = render(<View src="" defaultValue={part} onValueChange={onValueChange} />)
    rerender(<View defaultValue={part} onValueChange={onValueChange} />)
    load()
    expect(area().style.left).toBe('20%')
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it('tells the page each time that it is emptied', () => {
    const onValueChange = vi.fn()
    const { rerender } = render(<View value={null} onValueChange={onValueChange} />)
    load()
    const [[whole] = []] = onValueChange.mock.calls
    rerender(<View value={whole} onValueChange={onValueChange} />)
    rerender(<View value={null} onValueChange={onValueChange} />)
    expect(onValueChange.mock.calls).toEqual([[whole], [whole]])
  })

  it('holds a form back while its picture cannot be shown, also with a part from before', async () => {
    const send = vi.fn((_: FormData) => undefined)
    render(
      <Form onSubmit={send}>
        <View name="part" required defaultValue={part} />
      </Form>,
    )
    fireEvent.error(image())
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(send).not.toHaveBeenCalled()
  })

  it('counts in a form', async () => {
    const send = vi.fn((_: FormData) => undefined)
    render(
      <Form onSubmit={send}>
        <View name="part" required description="Any shape." error="Too dark." />
        <View label="Cover" name="cover" src="/cover.png" disabled />
      </Form>,
    )
    const group = screen.getByRole('group', { name: 'Your picture' })
    expect(descriptionOf(group)).toBe('required Too dark.')
    const [first] = screen.getAllByRole('img', { hidden: true })
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(send).not.toHaveBeenCalled()
    fireEvent.load(first as Element)
    await userEvent.click(screen.getByRole('link', { name: /^Your picture: / }))
    expect(document.activeElement).toBe(slider('Chosen part'))
  })

  it('sends four numbers', async () => {
    const { container } = render(
      <form>
        <View name="part" defaultValue={part} />
      </form>,
    )
    const sent = () => new FormData(container.querySelector('form') ?? undefined).get('part')
    // Also while the picture is on its way, or cannot be loaded.
    expect(JSON.parse(String(sent()))).toEqual(part)
    load()
    expect(JSON.parse(String(sent()))).toEqual(part)
  })

  it('cannot be changed while disabled', () => {
    const change = vi.fn()
    render(<View value={part} disabled onValueChange={change} error="Too dark." />)
    load()
    drag(area(), 20, 20)
    expect(change).not.toHaveBeenCalled()
    expect(screen.queryByText('Too dark.')).toBeNull()
    for (const one of screen.getAllByRole<HTMLInputElement>('slider'))
      expect(one.disabled).toBe(true)
  })

  it('is the picture itself on a server', () => {
    const html = renderToString(<View value={part} />)
    expect(html).toContain('src="/bay.png"')
    expect(html).not.toContain('Loading the picture')
  })
})
