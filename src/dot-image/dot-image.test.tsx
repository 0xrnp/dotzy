import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf as sizeBox, stop } from '../dot-board/canvas.test.helper'
import { DotImage } from '.'
import { coverOf, ownColor, sample, sizeOf, stretch } from './sample'
import { ImageStage } from './stage'

/** The test browser neither loads nor draws. */
function load(readable: boolean) {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(60)
  vi.spyOn(ImageStage.prototype, 'draw').mockReturnValue(readable)
  const turn = vi.spyOn(ImageStage.prototype, 'turn').mockImplementation(() => {})
  return { turn }
}
const box = () => screen.getByRole('img').parentElement

afterEach(stop)

describe('reading a picture', () => {
  it('averages the pixels under each dot', () => {
    const [w, b] = [
      [255, 255, 255, 255],
      [0, 0, 0, 255],
    ]
    // Two dots of 2 by 2 pixels: white, and a red one that is half black.
    const red = [255, 0, 0, 255]
    const { light, color } = sample(
      [w, w, red, b, w, w, b, red].flatMap((p) => p ?? []),
      2,
      1,
      2,
    )
    expect(light[0]).toBeCloseTo(1)
    expect(light[1]).toBeLessThan(0.5)
    expect([...color.slice(0, 3)]).toEqual([255, 255, 255])
    expect(color[3]).toBeGreaterThan(170)
    expect(color[4]).toBe(0)
  })

  it('has larger dots for light on a dark page, and for ink on a light one', () => {
    expect(sizeOf(0.9, true)).toBeGreaterThan(sizeOf(0.2, true))
    expect(sizeOf(0.9, false)).toBeLessThan(sizeOf(0.2, false))
    expect(sizeOf(0, true)).toBeGreaterThan(0)
    expect(sizeOf(1, false)).toBeGreaterThan(0)
  })

  it('uses the whole range, and leaves a picture of one colour alone', () => {
    const wide = stretch(Float32Array.of(0.3, 0.4, 0.5))
    expect([wide[0], wide[2]]).toEqual([0, 1])
    expect([...stretch(Float32Array.of(0.5, 0.5))]).toEqual([0.5, 0.5])
  })

  it('makes its own colours fuller, because the size says how much there is', () => {
    const dark = ownColor([20, 40, 80], true)
    expect(dark.full[2]).toBeGreaterThan(80)
    const pale = ownColor([255, 220, 184], false)
    expect(pale.light).toBeLessThan(0.8)
    expect(pale.full[2]).toBeLessThan(184)
  })

  it('cuts a picture as object-fit: cover does', () => {
    expect(coverOf(200, 100, 50, 50)).toEqual([50, 0, 100, 100])
  })
})

describe('DotImage', () => {
  it('is a plain picture in the HTML of a server', () => {
    const html = renderToString(<DotImage src="/a.png" alt="A hill" width={60} reveal="press" />)
    expect(html).toContain(
      '<span class="dw-dot-image"><img width="60" src="/a.png" alt="A hill"/></span>',
    )
  })

  it('hides the picture from the eye only once there are dots', () => {
    load(true)
    render(<DotImage src="/a.png" alt="A hill" className="mine" />)
    expect(box()?.dataset.shown).toBe('dots')
    expect(box()?.className).toBe('dw-dot-image mine')
    expect(screen.getByRole('img', { name: 'A hill' })).toBeTruthy()
  })

  it('leaves a picture that may not be read as it is, without a button that does nothing', () => {
    load(false)
    render(<DotImage src="https://elsewhere.example/a.png" alt="A hill" reveal="press" />)
    expect(box()?.dataset.shown).toBe('plain')
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('shows the words when the picture does not come', () => {
    const onError = vi.fn()
    render(<DotImage src="/gone.png" alt="A hill" onError={onError} />)
    act(() => {
      fireEvent.error(screen.getByRole('img'))
    })
    expect(onError).toHaveBeenCalledTimes(1)
    expect(box()?.dataset.shown).toBe('plain')
  })

  it('turns to the whole picture and back with a named button', () => {
    const { turn } = load(true)
    render(<DotImage src="/a.png" alt="A hill" reveal="press" revealLabel="Show the photo" />)
    const button = screen.getByRole('button', { name: 'Show the photo', pressed: false })
    fireEvent.click(button, { detail: 0 })
    expect(turn).toHaveBeenLastCalledWith(true, null)
    fireEvent.click(button, { detail: 1, clientX: 5, clientY: 6 })
    expect(turn).toHaveBeenLastCalledWith(false, { x: 5, y: 6 })
  })
})

describe('the drawing', () => {
  const [red, blue] = [
    [220, 30, 30],
    [30, 30, 220],
  ] as const

  /** A picture of 80 by 80 pixels, red on the left and blue on the right, in 10 by 10 dots. */
  function setup() {
    vi.useFakeTimers()
    sizeBox(80)
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true)
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(80)
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(80)
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 80, 80),
    )
    const dots = fakeCanvases((x) => (x < 0.5 ? red : blue))
    return () => dots(document.querySelector('.dw-dot-image canvas'), 10)
  }
  const whole = Array.from({ length: 100 }, (_, dot) => ({
    ink: 1,
    color: [...(dot % 10 < 5 ? red : blue)],
  }))
  const flag = { src: '/a.png', alt: 'A flag', columns: 10 }
  const picture = <DotImage {...flag} reveal="press" />

  it('is dots in one colour, and the picture itself after a press', async () => {
    const read = setup()
    render(picture)
    await pass(3)
    const dots = read()
    expect(new Set(dots.map(({ color }) => color.join())).size).toBe(1)
    expect(Math.max(...dots.map(({ ink }) => ink))).toBeLessThan(0.95)
    fireEvent.click(screen.getByRole('button'), { detail: 0 })
    await pass(2)
    expect(read()).toEqual(whole)
    fireEvent.click(screen.getByRole('button'), { detail: 0 })
    await pass(2)
    expect(read()).toEqual(dots)
  })

  it('still has its picture after the page moved to another screen', async () => {
    const read = setup()
    render(picture)
    await pass(3)
    vi.stubGlobal('devicePixelRatio', 2)
    fireEvent.click(screen.getByRole('button'), { detail: 0 })
    await pass(2)
    expect(document.querySelector('canvas')?.width).toBe(160)
    expect(read()).toEqual(whole)
  })

  it('lets the picture through around the pointer, on another screen too', async () => {
    const read = setup()
    const { rerender } = render(picture)
    await pass(3)
    const before = read()
    const move = () => fireEvent.pointerMove(box() ?? document.body, { clientX: 12, clientY: 44 })
    for (const density of [1, 2]) {
      vi.stubGlobal('devicePixelRatio', density)
      move()
      await pass(1)
      const [near, far] = [read()[51], read()[9]]
      expect(near?.color).toEqual([...red])
      expect(far?.color).toEqual(before[9]?.color)
    }
    // Drawn again while the pointer is still there.
    rerender(<DotImage {...flag} reveal="press" color="own" />)
    await pass(1)
    expect(read()[51]?.color).toEqual([...red])
    rerender(picture)
    await pass(1)
    fireEvent.pointerLeave(box() ?? document.body)
    await pass(1)
    expect(read()[51]?.color).toEqual(before[51]?.color)
  })

  it('covers the picture with its dots, wherever a style of its own puts it', async () => {
    setup()
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(30)
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(5)
    render(<DotImage src="/a.png" alt="A flag" style={{ width: 80 }} />)
    const { style } = box() ?? document.body
    const place = ['left', 'top', 'width', 'height'].map((side) =>
      style.getPropertyValue(`--dw-picture-${side}`),
    )
    expect(place).toEqual(['30px', '5px', '80px', '80px'])
  })
})
