import type { Tone } from './wire'

type Rgb = readonly [number, number, number]

export interface Palette {
  /** Ten steps from the running head's colour to the tone itself. */
  readonly ramps: Readonly<Record<Tone, readonly string[]>>
  readonly solid: Readonly<Record<Tone, string>>
  glow(tone: Tone): CanvasImageSource | null
}

const VARIABLES: Record<Tone, string> = {
  ink: '--ww-ink',
  accent: '--ww-accent',
  good: '--ww-good',
  series2: '--ww-function',
  series3: '--ww-string',
  series4: '--ww-type',
  series5: '--ww-number',
  hot: '--ww-hot',
  strain: '--ww-strain',
  ground: '--ww-ground',
}
const FALLBACK: Record<Tone, Rgb> = {
  ink: [244, 240, 234],
  accent: [244, 240, 234],
  good: [169, 216, 176],
  series2: [168, 200, 255],
  series3: [217, 201, 168],
  series4: [201, 194, 240],
  series5: [255, 181, 158],
  hot: [255, 75, 62],
  strain: [255, 181, 158],
  ground: [12, 11, 12],
}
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

export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element)
  const tones = Object.keys(VARIABLES) as Tone[]
  const colors = Object.fromEntries(
    tones.map((t) => [t, parse(style.getPropertyValue(VARIABLES[t]).trim()) ?? FALLBACK[t]]),
  ) as Record<Tone, Rgb>

  const each = <T>(make: (tone: Tone) => T) =>
    Object.fromEntries(tones.map((t) => [t, make(t)])) as Record<Tone, T>
  const sprites = new Map<Tone, HTMLCanvasElement | null>()

  return {
    solid: each((t) => css(colors[t])),
    ramps: each((t) => {
      const from = t === 'ground' ? colors.ground : colors.ink
      return Array.from({ length: STEPS }, (_, i) =>
        css(from.map((v, k) => v + ((colors[t][k] ?? v) - v) * (i / (STEPS - 1)))),
      )
    }),
    glow(tone) {
      const known = sprites.get(tone)
      if (known !== undefined) return known
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 96
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const [r, g, b] = colors[tone]
        const light = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
        light.addColorStop(0, `rgb(${r} ${g} ${b} / 0.8)`)
        light.addColorStop(0.35, `rgb(${r} ${g} ${b} / 0.25)`)
        light.addColorStop(1, `rgb(${r} ${g} ${b} / 0)`)
        ctx.fillStyle = light
        ctx.fillRect(0, 0, 96, 96)
      }
      const sprite = ctx ? canvas : null
      sprites.set(tone, sprite)
      return sprite
    },
  }
}
