import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { DotField } from '.'
import { behind, lift, RING_SECONDS, ringLift } from './pattern'
import { FieldStage } from './stage'

afterEach(stop)

const grid = Array.from({ length: 60 * 40 }, (_, i) => [i % 60, Math.floor(i / 60)] as const)
const all = (pattern: 'still' | 'wave' | 'rain', time: number) =>
  grid.map(([x, y]) => lift(pattern, x, y, time))

describe('patterns', () => {
  it.each(['wave', 'rain'] as const)('%s moves, and lifts some dots but not most', (pattern) => {
    const now = all(pattern, 3)
    expect(now.every((up) => up >= 0 && up <= 1)).toBe(true)
    const lifted = now.filter((up) => up > 0.5).length / now.length
    expect(lifted).toBeGreaterThan(0.01)
    expect(lifted).toBeLessThan(0.4)
    expect(all(pattern, 3.5)).not.toEqual(now)
  })

  it('has nothing to move when it is still', () => {
    expect(Math.max(...all('still', 9))).toBe(0)
  })

  it('sends a ring outwards that gets weaker and ends', () => {
    const strongest = (age: number) => {
      const found = Array.from({ length: 700 }, (_, far) => ringLift(far, age))
      const most = Math.max(...found)
      return [found.indexOf(most), most] as const
    }
    const [early, late] = [strongest(0.2), strongest(0.8)]
    expect(late[0]).toBeGreaterThan(early[0])
    expect(late[1]).toBeLessThan(early[1])
    expect(strongest(RING_SECONDS)[1]).toBe(0)
  })
})

it('steps back behind words, and nowhere else', () => {
  const marks = behind([{ left: 130, right: 150, top: 60, bottom: 70 }], {
    left: 100,
    top: 50,
    columns: 6,
    rows: 3,
    gap: 10,
  })
  // Rows and columns of 10 pixels, and a dot is in the middle of each.
  const row = [0, 0, 1, 1, 1, 1]
  expect([...marks]).toEqual([...row, ...row, ...row])
  expect(
    behind([{ left: 0, right: 40, top: 60, bottom: 70 }], {
      left: 100,
      top: 50,
      columns: 2,
      rows: 1,
      gap: 10,
    }),
  ).toEqual(new Uint8Array(2))
})

describe('DotField', () => {
  it('never takes a press from what is in it', async () => {
    const press = vi.fn()
    const down = vi.fn()
    const ring = vi.spyOn(FieldStage.prototype, 'press')
    render(
      <DotField className="mine" data-testid="field" onClick={down}>
        <button type="button" onClick={press}>
          go
        </button>
      </DotField>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'go' }))
    expect(press).toHaveBeenCalledTimes(1)
    expect(down).toHaveBeenCalledTimes(1)
    // A button that is worked with the keyboard rings nothing.
    fireEvent.click(screen.getByRole('button', { name: 'go' }))
    expect(ring).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('field').className).toBe('dz-dot-field mine')
  })

  it('follows a finger that is down, and lets go when it lifts', () => {
    const point = vi.spyOn(FieldStage.prototype, 'point')
    render(<DotField data-testid="under-finger">Words</DotField>)
    const field = screen.getByTestId('under-finger')
    fireEvent.touchMove(field, { touches: [{ clientX: 5, clientY: 6 }] })
    expect(point).toHaveBeenLastCalledWith({ x: 5, y: 6 })
    fireEvent.touchEnd(field, { touches: [] })
    expect(point).toHaveBeenLastCalledWith(null)
  })

  it('follows a pointer, but not a finger that scrolls', () => {
    const point = vi.spyOn(FieldStage.prototype, 'point')
    render(<DotField data-testid="field">text</DotField>)
    const field = screen.getByTestId('field')
    fireEvent.pointerMove(field, { pointerType: 'touch', clientX: 1, clientY: 1 })
    expect(point).not.toHaveBeenCalled()
    fireEvent.pointerMove(field, { pointerType: 'mouse', clientX: 3, clientY: 4 })
    expect(point).toHaveBeenLastCalledWith({ x: 3, y: 4 })
    fireEvent.pointerLeave(field)
    expect(point).toHaveBeenLastCalledWith(null)
  })

  it('shows its children without scripts, and hides the dots from assistive technology', () => {
    expect(renderToString(<DotField>words</DotField>)).toBe(
      '<div class="dz-dot-field"><span class="dz-dot-field-dots" aria-hidden="true"><canvas></canvas></span>words</div>',
    )
  })
})

describe('the drawing', () => {
  /** A field of 20 by 10 dots. The words of an element are as high as its `data-row` says. */
  function setup() {
    vi.useFakeTimers()
    sizeOf(320, 160)
    let scrolled = 0
    vi.spyOn(Range.prototype, 'getClientRects').mockImplementation(function (this: Range) {
      const element = this.startContainer.parentElement
      const rects: DOMRect[] = []
      if (element && !element.closest('[hidden]'))
        rects.push(new DOMRect(40, Number(element.dataset.row) * 16 + 2 - scrolled, 200, 12))
      return Object.assign(rects, { item: (i: number) => rects[i] ?? null })
    })
    const dots = fakeCanvases()
    /** The rows in which dots step back. */
    const behindWords = () => {
      const ink = dots(document.querySelector('.dz-dot-field-dots canvas'), 20).map((d) => d.ink)
      const most = Math.max(...ink)
      return Array.from({ length: 10 }, (_, row) => row).filter(
        (row) => (ink[row * 20 + 8] ?? 0) < most / 2,
      )
    }
    return {
      dots,
      behindWords,
      scroll: (element: Element, by: number) => {
        scrolled = by
        fireEvent.scroll(element)
      },
    }
  }

  it('steps back behind the words that are shown now', async () => {
    const { behindWords } = setup()
    const tabs = (first: boolean) => (
      <DotField>
        <p data-row="2" hidden={!first}>
          first
        </p>
        <p data-row="7" hidden={first}>
          second
        </p>
      </DotField>
    )
    const { rerender } = render(tabs(true))
    await pass(0.5)
    expect(behindWords()).toEqual([2])
    rerender(tabs(false))
    await pass(0.5)
    expect(behindWords()).toEqual([7])
  })

  it('follows words that scroll, and only where they can be seen', async () => {
    const { behindWords, scroll } = setup()
    render(
      <DotField>
        <div data-testid="list" style={{ overflow: 'auto' }}>
          <p data-row="3">one</p>
          <p data-row="5">two</p>
          <p data-row="9">three</p>
        </div>
      </DotField>,
    )
    const list = screen.getByTestId('list')
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 48, 320, 64))
    scroll(list, 0)
    await pass(0.5)
    expect(behindWords()).toEqual([3, 5])
    scroll(list, 48)
    await pass(0.5)
    expect(behindWords()).toEqual([6])
  })

  it('swells around the pointer and rests again', async () => {
    const { dots } = setup()
    render(<DotField data-testid="field"> </DotField>)
    await pass(0.5)
    const read = () => dots(document.querySelector('canvas'), 20).map(({ ink }) => ink)
    const rest = read()
    const field = screen.getByTestId('field')
    fireEvent.pointerMove(field, { pointerType: 'mouse', clientX: 40, clientY: 40 })
    await pass(1)
    expect(read()[42]).toBeGreaterThan((rest[42] ?? 0) * 2)
    expect(read()[199]).toBe(rest[199])
    fireEvent.pointerLeave(field)
    await pass(3)
    expect(read()).toEqual(rest)
  })

  it.each([0, -5, 1])('has an end of dots with a gap of %s', async (gap) => {
    setup()
    render(<DotField gap={gap}>words</DotField>)
    await pass(0.2)
    expect(document.querySelector('canvas')?.width).toBe(320)
  })
})
