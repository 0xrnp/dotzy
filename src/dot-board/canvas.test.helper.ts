import { act, cleanup } from '@testing-library/react'
import { vi } from 'vitest'

type Color = readonly [red: number, green: number, blue: number]

/**
 * The test browser has no canvas. With this every canvas keeps the last image that was put on it,
 * and a picture that is drawn on one looks like `picture`, by the share from the left and the top.
 */
export function fakeCanvases(picture: (x: number, y: number) => Color = () => [0, 0, 0]) {
  const images = new WeakMap<HTMLCanvasElement, ImageData>()
  const contexts = new WeakMap<HTMLCanvasElement, unknown>()
  const make = (canvas: HTMLCanvasElement) => {
    let drawn = false
    const known = {
      canvas,
      fillStyle: '',
      createImageData: (width: number, height: number) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
      }),
      putImageData: (image: ImageData) => images.set(canvas, image),
      drawImage: () => {
        drawn = true
      },
      getImageData: (_x: number, _y: number, width: number, height: number) => {
        const data = new Uint8ClampedArray(width * height * 4)
        const filled = known.fillStyle
          .match(/[\da-f]{2}/gi)
          ?.map((part) => Number.parseInt(part, 16))
        for (let i = 0; i < width * height; i++) {
          const x = i % width
          const color = drawn ? picture(x / width, (i - x) / width / height) : (filled ?? [0, 0, 0])
          data.set([...color, 255], i * 4)
        }
        return { width, height, data }
      },
    }
    // Wires call many more, and nothing has to come of it.
    return new Proxy(known, {
      get: (target, key) =>
        key in target ? Reflect.get(target, key) : () => ({ addColorStop: () => {} }),
    })
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
  ) {
    if (!contexts.has(this)) contexts.set(this, make(this))
    return contexts.get(this) as RenderingContext
  })

  /** The cell of every dot, row by row: how much of it is covered, and the colour in its middle. */
  return (canvas: Element | null, columns: number) => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('This is not a canvas.')
    const image = images.get(canvas)
    if (!image) return []
    const { data, width, height } = image
    const pitch = width / columns
    return Array.from({ length: columns * Math.round(height / pitch) }, (_, dot) => {
      const column = dot % columns
      const row = (dot - column) / columns
      let ink = 0
      for (let y = 0; y < pitch; y++)
        for (let x = 0; x < pitch; x++)
          ink += data[((row * pitch + y) * width + column * pitch + x) * 4 + 3] ?? 0
      const middle = ((row * pitch + (pitch >> 1)) * width + column * pitch + (pitch >> 1)) * 4
      return { ink: ink / 255 / pitch ** 2, color: [...data.slice(middle, middle + 3)] }
    })
  }
}

/** Lets this many seconds pass, frame by frame. Needs `vi.useFakeTimers()`. */
export const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000))

/** Gives elements a size, which the test browser does not know. */
export function sizeOf(width: number, height = width) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height)
}

/** For `afterEach`. The loop that draws must come to rest, or it waits for a clock that is gone. */
export function stop() {
  cleanup()
  if (vi.isFakeTimers()) vi.advanceTimersByTime(100)
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
}
