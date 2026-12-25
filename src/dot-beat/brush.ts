import type { Sheet } from '../dot-morph/sheet'
import type { Palette } from '../engine/palette'
import type { Tone } from '../engine/wire'

const parts = (palette: Palette, tone: Tone): readonly [number, number, number] => {
  const [red = 0, green = 0, blue = 0] = palette.solid(tone).match(/\d+/g)?.map(Number) ?? []
  return [red, green, blue]
}

/** Draws dots between the colour of the text and the colour of what is heard. */
export class Brush {
  readonly #sheet: Sheet
  #rest: readonly [number, number, number] = [0, 0, 0]
  #lit: readonly [number, number, number] = [0, 0, 0]
  /** For all dots, while a picture arrives. */
  strength = 1

  constructor(sheet: Sheet) {
    this.#sheet = sheet
  }

  color(palette: Palette, tone: Tone): void {
    this.#rest = parts(palette, 'ink')
    this.#lit = parts(palette, tone)
  }

  /** `lit` goes from 0, the colour of the text, to 1. */
  dot(x: number, y: number, radius: number, strength: number, lit: number): void {
    const [red, green, blue] = this.#rest
    const [toRed, toGreen, toBlue] = this.#lit
    const share = Math.max(0, Math.min(1, lit))
    this.#sheet.dot(
      x,
      y,
      radius,
      Math.min(1, strength) * this.strength,
      red + (toRed - red) * share,
      green + (toGreen - green) * share,
      blue + (toBlue - blue) * share,
    )
  }
}
