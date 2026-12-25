import type { Tone } from './wire'

type Rgb = readonly [number, number, number]

export interface Palette {
  solid(tone: Tone): string
  /** Ten steps from the running head's colour to the tone itself. */
  ramp(tone: Tone): readonly string[]
  glow(tone: Tone): CanvasImageSource | null
}

const VARIABLES: Readonly<Record<string, string>> = {
  ink: '--dz-ink',
  accent: '--dz-accent',
  good: '--dz-good',
  series2: '--dz-function',
  series3: '--dz-string',
  series4: '--dz-type',
  series5: '--dz-number',
  hot: '--dz-hot',
  strain: '--dz-strain',
  ground: '--dz-ground',
}
/** The colour of work. They look like `accent` for as long as nobody sets them. */
const WORK: Readonly<Record<string, string>> = {
  live: '--dz-live',
  busy: '--dz-busy',
  done: '--dz-done',
}
/** For a page without the library's styles. */
const FALLBACK: Readonly<Record<string, Rgb>> = {
  good: [169, 216, 176],
  hot: [255, 75, 62],
  strain: [255, 181, 158],
  ground: [12, 11, 12],
}
const INK: Rgb = [244, 240, 234]
const STEPS = 10
const css = (c: readonly number[]) => `rgb(${c.map(Math.round).join(' ')})`

let probe: CanvasRenderingContext2D | null | undefined

/** Draws one pixel, so any CSS colour format works, including oklch and color-mix. */
function parse(color: string): Rgb | null {
  if (!color) return null
  if (probe === undefined) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    probe = canvas.getContext('2d', { willReadFrequently: true })
  }
  if (!probe) return null
  probe.clearRect(0, 0, 1, 1)
  probe.fillStyle = '#000'
  probe.fillStyle = color
  probe.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0] = probe.getImageData(0, 0, 1, 1).data
  return [r, g, b]
}

/** A tone as CSS writes it. */
export const cssColor = (tone: Tone): string => {
  const work = WORK[tone]
  if (work) return `var(${work}, var(--dz-accent))`
  const variable = VARIABLES[tone]
  return variable ? `var(${variable})` : tone
}

/** What the browser makes of a colour at this place, so that `var(--mine)` works in a drawing. */
function computed(element: Element, color: string): string {
  const probe = document.createElement('span')
  probe.style.color = color
  // Inside a canvas nothing is ever shown.
  element.append(probe)
  const found = getComputedStyle(probe).color
  probe.remove()
  return found
}

function remember<T>(make: (tone: Tone) => T): (tone: Tone) => T {
  const known = new Map<Tone, T>()
  return (tone) => {
    const old = known.get(tone)
    if (old !== undefined) return old
    const made = make(tone)
    known.set(tone, made)
    return made
  }
}

/** Reads a colour when it is first needed, and keeps it. */
export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element)
  const read = (variable: string) => style.getPropertyValue(variable).trim()
  const rgb = remember((tone): Rgb => {
    const work = WORK[tone]
    if (work) {
      const own = read(work)
      return own ? (parse(computed(element, own)) ?? INK) : rgb('accent')
    }
    const variable = VARIABLES[tone]
    return parse(variable ? read(variable) : computed(element, tone)) ?? FALLBACK[tone] ?? INK
  })
  return {
    solid: remember((tone) => css(rgb(tone))),
    ramp: remember((tone) => {
      const from = rgb(tone === 'ground' ? 'ground' : 'ink')
      const to = rgb(tone)
      return Array.from({ length: STEPS }, (_, i) =>
        css(from.map((v, k) => v + ((to[k] ?? v) - v) * (i / (STEPS - 1)))),
      )
    }),
    glow: remember((tone) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 96
      const ctx = canvas.getContext('2d')
      if (!ctx) return null
      const [r, g, b] = rgb(tone)
      const light = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
      light.addColorStop(0, `rgb(${r} ${g} ${b} / 0.8)`)
      light.addColorStop(0.35, `rgb(${r} ${g} ${b} / 0.25)`)
      light.addColorStop(1, `rgb(${r} ${g} ${b} / 0)`)
      ctx.fillStyle = light
      ctx.fillRect(0, 0, 96, 96)
      return canvas
    }),
  }
}
