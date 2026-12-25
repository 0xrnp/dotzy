import { vi } from 'vitest'

/** After `fakeCanvases()`: every letter is six tenths as wide as the font is large. */
export function fakeLetters(): void {
  const getContext = vi.mocked(HTMLCanvasElement.prototype.getContext)
  const make = getContext.getMockImplementation()
  getContext.mockImplementation(function (this: HTMLCanvasElement, ...how) {
    const pen = make?.apply(this, how) ?? null
    if (pen) Object.assign(pen, letters)
    return pen
  })
}

const letters = {
  font: '',
  measureText(text: string) {
    const size = Number(/([\d.]+)px/.exec(this.font)?.[1] ?? 0)
    return {
      width: text.length * size * 0.6,
      actualBoundingBoxLeft: 0,
      actualBoundingBoxRight: text.length * size * 0.6,
      actualBoundingBoxAscent: size * 0.75,
      actualBoundingBoxDescent: size * 0.2,
    }
  },
}
