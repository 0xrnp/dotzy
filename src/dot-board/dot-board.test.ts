import { afterEach, describe, expect, it, vi } from 'vitest'
import { DotBoard, type DotBoardOptions, PICTURE, rgb, WHOLE } from '.'
import { fakeCanvases } from './canvas.test.helper'
import { makeStamps } from './stamps'

/** The test browser has no canvas. This one keeps the image that was put on it. */
function makeCanvas() {
  const canvas = document.createElement('canvas')
  const put = vi.fn()
  const ctx = {
    createImageData: (width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
    }),
    putImageData: put,
  }
  vi.spyOn(canvas, 'getContext').mockReturnValue(ctx as unknown as RenderingContext)
  return { canvas, put }
}

function setup(options: Partial<DotBoardOptions> = {}) {
  const { canvas, put } = makeCanvas()
  const board = new DotBoard(canvas, { columns: 4, rows: 3, gap: 8, motion: 'lively', ...options })
  const image = (): { width: number; data: Uint8ClampedArray } => put.mock.lastCall?.[0]
  /** Red, green, blue and alpha in the middle of a dot. */
  const pixel = (dot: number) => {
    const { width, data } = image()
    const x = (dot % board.columns) * 8 + 4
    const y = Math.floor(dot / board.columns) * 8 + 4
    return [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)]
  }
  return { board, canvas, put, pixel }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('stamps', () => {
  it('covers more with every size, all of the cell in the end, and nothing at first', () => {
    const { steps, cover } = makeStamps(7)
    const sums = Array.from({ length: steps + 1 }, (_, i) =>
      cover.slice(i * 49, (i + 1) * 49).reduce((sum, n) => sum + n, 0),
    )
    expect(sums[0]).toBe(0)
    expect(sums.at(-1)).toBe(49 * 255)
    expect(sums).toEqual(sums.toSorted((a, b) => a - b))
  })
})

describe('DotBoard', () => {
  it('draws a dot in its cell, and puts only what changed on the canvas', () => {
    const { board, put, pixel } = setup()
    board.step(0)
    board.next.size[6] = WHOLE
    board.next.strength[6] = 1
    board.next.tone[6] = rgb(10, 20, 30)
    board.go()
    expect(board.step(0.016)).toBe(false)
    expect(put.mock.lastCall?.slice(3)).toEqual([16, 8, 8, 8])
    expect(pixel(6).slice(0, 3)).toEqual([10, 20, 30])
    expect(pixel(6)[3]).toBeGreaterThan(180)
    expect(pixel(5)[3]).toBe(0)
  })

  it('leaves nothing behind when a dot gets smaller', () => {
    const { board, put } = setup()
    const inked = () => {
      const { data }: { data: Uint8ClampedArray } = put.mock.lastCall?.[0] ?? { data: [] }
      return data.filter((n, i) => i % 4 === 3 && n > 0).length
    }
    const sizes = [WHOLE, 0.3, 0].map((size) => {
      board.next.size[6] = size
      board.next.strength[6] = 1
      board.go()
      board.step(0)
      return inked()
    })
    expect(sizes[0]).toBe(64)
    expect(sizes[1]).toBeGreaterThan(0)
    expect(sizes[1]).toBeLessThan(17)
    expect(sizes[2]).toBe(0)
  })

  it('takes its time, waits its turn in a wave, and then rests', () => {
    const { board, pixel, put } = setup()
    const { size, strength, tone, delay } = board.next
    for (const dot of [0, 3]) {
      size[dot] = 1
      strength[dot] = 1
      tone[dot] = rgb(255, 255, 255)
      delay[dot] = dot * 0.1
    }
    board.go({ seconds: 0.2, ease: 'linear' })
    expect(board.step(0.1)).toBe(true)
    const halfway = pixel(0)[3] ?? 0
    expect(halfway).toBeGreaterThan(80)
    expect(pixel(3)[3]).toBe(0)
    expect(board.step(0.1)).toBe(true)
    expect(pixel(0)[3]).toBeGreaterThan(halfway)
    expect(board.step(0.5)).toBe(false)
    expect(pixel(3)[3]).toBeGreaterThan(180)
    const { length } = put.mock.calls
    board.go({ seconds: 0.2, ease: 'linear' })
    board.step(0.1)
    expect(put).toHaveBeenCalledTimes(length)
  })

  it('sends a swell through dots that stay as they are, but not through those that never go', () => {
    const { board, pixel } = setup()
    board.next.size.fill(1)
    board.next.strength.fill(0.2)
    board.go()
    board.step(0)
    const before = pixel(1)[3] ?? 0
    board.next.delay[2] = Number.POSITIVE_INFINITY
    board.go({ seconds: 0.2, ease: 'settle', swell: 0.5 })
    expect(board.step(0.1)).toBe(true)
    expect(pixel(1)[3]).toBeGreaterThan(before * 2)
    const quiet = pixel(2)[3]
    expect(board.step(0.11)).toBe(false)
    expect(pixel(1)[3]).toBe(before)
    expect(pixel(2)[3]).toBe(quiet)
  })

  it('jumps when motion is off', () => {
    const { board, pixel } = setup({ motion: 'off' })
    board.next.size[0] = 1
    board.next.strength[0] = 1
    board.next.delay[0] = 5
    board.go({ seconds: 9, ease: 'pop', swell: 1 })
    expect(board.step(0)).toBe(false)
    expect(pixel(0)[3]).toBeGreaterThan(180)
  })

  it('finishes what moves when motion is turned off on the way', () => {
    const { board, pixel } = setup()
    board.next.size.fill(1)
    board.next.strength.fill(1)
    board.go({ seconds: 9, ease: 'linear' })
    board.step(0.1)
    board.update({ motion: 'off' })
    expect(board.step(0)).toBe(false)
    expect(pixel(7)[3]).toBeGreaterThan(180)
  })

  it('draws nothing out of sight, and everything once it is seen', () => {
    let see: (visible: boolean) => void = () => {}
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(notify: (entries: { isIntersecting: boolean }[]) => void) {
          see = (isIntersecting) => notify([{ isIntersecting }])
        }
        observe() {}
        disconnect() {}
      },
    )
    const told: string[] = []
    const { board, put, pixel } = setup({
      onStep: (_, motion) => {
        told.push(motion)
        return true
      },
    })
    see(false)
    board.next.size.fill(1)
    board.next.strength.fill(1)
    board.go({ seconds: 3, ease: 'linear' })
    expect(board.step(0.016)).toBe(false)
    expect(put).not.toHaveBeenCalled()
    see(true)
    expect(board.step(0.016)).toBe(true)
    expect(pixel(11)[3]).toBeGreaterThan(180)
    expect(told).toEqual(['off', 'lively'])
  })

  it('waits with what should be seen, but not without motion', () => {
    const act = vi.fn()
    const { board } = setup()
    board.whenSeen(act)
    expect(board.step(0)).toBe(true)
    board.step(0)
    expect(act).not.toHaveBeenCalled()
    expect(board.step(0)).toBe(false)
    expect(act).toHaveBeenCalledTimes(1)
    board.step(0)
    setup({ motion: 'off' }).board.whenSeen(act)
    expect(act).toHaveBeenCalledTimes(2)
  })

  it('gives every way to move its own middle, and the same end', () => {
    const halfway = (['linear', 'settle', 'glide', 'pop'] as const).map((ease) => {
      const { board, pixel } = setup()
      board.next.size.fill(WHOLE)
      board.go()
      board.step(0)
      board.next.strength.fill(0.5)
      board.go({ seconds: 1, ease })
      board.step(0.25)
      const early = pixel(0)[3] ?? 0
      board.step(1)
      return [early, pixel(0)[3] ?? 0]
    })
    const [linear = 0, settle = 0, glide = 0, pop = 0] = halfway.map(([early]) => early)
    expect(glide).toBeLessThan(linear)
    expect(linear).toBeLessThan(settle)
    expect(settle).toBeLessThan(pop)
    expect(new Set(halfway.map(([, end]) => end)).size).toBe(1)
  })

  it('reads its colours again after a change of theme, and only then', () => {
    const dots = fakeCanvases()
    const canvas = document.createElement('canvas')
    document.body.append(canvas)
    canvas.style.setProperty('--dw-good', '#0a141e')
    const board = new DotBoard(canvas, { columns: 2, rows: 1, gap: 8, motion: 'lively' })
    const good = board.tone('good')
    expect(board.tone('good')).toBe(good)
    expect(board.tone('hot')).not.toBe(good)
    board.next.size.fill(1)
    board.next.strength.fill(1)
    board.next.tone.fill(good)
    board.go()
    board.refresh('dark')
    board.step(0)
    expect(dots(canvas, 2)[0]?.color).toEqual([10, 20, 30])
    canvas.style.setProperty('--dw-good', '#c8d2dc')
    board.refresh('dark')
    board.step(0)
    expect(dots(canvas, 2)[0]?.color).toEqual([10, 20, 30])
    board.refresh('light')
    board.step(0)
    expect(dots(canvas, 2)[0]?.color).toEqual([200, 210, 220])
    canvas.remove()
  })

  it('draws as finely as another screen can show, and says that its pixels are others', () => {
    const onScreen = vi.fn()
    const { board, canvas } = setup({ onScreen })
    board.step(0)
    expect(board.pixels).toEqual([32, 24])
    vi.stubGlobal('devicePixelRatio', 2)
    board.step(0)
    expect(board.pixels).toEqual([64, 48])
    expect(canvas.style.width).toBe('32px')
    board.step(0)
    expect(onScreen).toHaveBeenCalledTimes(1)
  })

  it('shows a picture through the dots', () => {
    const { board, pixel } = setup()
    board.step(0)
    const [width, height] = board.pixels
    board.setPicture(new Uint32Array(width * height).fill(rgb(1, 2, 3)))
    board.next.size[5] = WHOLE
    board.next.strength[5] = 1
    board.next.tone[5] = PICTURE
    board.go()
    board.step(0)
    expect(pixel(5)).toEqual([1, 2, 3, 255])
  })

  it('keeps the dots that are in the old and the new board', () => {
    const { board, pixel } = setup()
    board.next.size[5] = 1
    board.next.strength[5] = 1
    board.go()
    board.step(0)
    board.update({ columns: 6 })
    board.step(0)
    expect(board.next.size).toHaveLength(18)
    expect(pixel(7)[3]).toBeGreaterThan(180)
    expect(pixel(5)[3]).toBe(0)
  })

  it('knows the dot at a place on the screen', () => {
    const { board, canvas } = setup()
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 50, 32, 24))
    expect(board.dotAt(104, 54)).toBe(0)
    expect(board.dotAt(131, 73)).toBe(11)
    expect(board.dotAt(99, 54)).toBe(-1)
    expect(board.locate(108, 62)).toEqual([0.5, 1])
  })

  it('works without a canvas to draw on', () => {
    const board = new DotBoard(document.createElement('canvas'), {
      columns: 2,
      rows: 2,
      gap: 4,
      motion: 'calm',
    })
    board.next.size.fill(1)
    board.go({ seconds: 0.1, ease: 'pop' })
    expect(board.step(0.2)).toBe(false)
    board.destroy()
  })
})
