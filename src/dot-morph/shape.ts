import { ownColor, sample, sizeOf, stretch } from '../dot-image/sample'
import type { Tone } from '../engine/wire'
import type { Cloud } from './swarm'

export interface DotMorphPoint {
  /** From the left of the box, in pixels. */
  x: number
  /** From the top of the box, in pixels. */
  y: number
  /** 1 touches a neighbour that is `gap` away. 0.84 when left out. */
  size?: number | undefined
  color?: Tone | undefined
}

export interface DotMorphBox {
  width: number
  height: number
  /** Pixels between two dots of the other shapes. */
  gap: number
}

interface Common {
  /** What the shape says or shows. It is the text that search and screen readers get. */
  label: string
  /** Its own colour. For a picture also `own`, for the colours that it has itself. */
  color?: Tone | 'own' | undefined
}

/** One thing that the dots can be. */
export type DotMorphShape =
  | (Omit<Common, 'label'> & {
      /** Drawn in the font of the box, as large as fits. A line break in it is kept. */
      text: string
      label?: string | undefined
    })
  | (Common & {
      /** The address of a picture. From your own site, or from one that allows others to read it. */
      src: string
      /** For a picture from another site, as on an `<img>`. */
      crossOrigin?: 'anonymous' | 'use-credentials' | undefined
    })
  | (Common & {
      /** The `d` of an SVG path. */
      path: string
      /** As on an `<svg>`. */
      viewBox?: string | undefined
      /** Draws the line of the path this wide, instead of filling it. */
      stroke?: number | undefined
    })
  | (Common & {
      /** Says where every dot goes, for a chart, a ring, or anything you can work out. */
      points: (box: DotMorphBox) => Iterable<DotMorphPoint>
    })

export const labelOf = (shape: DotMorphShape): string =>
  shape.label ?? ('text' in shape ? shape.text : '')

/** The longest line decides how large the words can be before there are dots. */
export const lettersOf = (text: string) =>
  text.split('\n').reduce((most, line) => Math.max(most, Math.min(line.length, 24)), 4)

/** The most dots of one shape. More would not be sixty pictures a second on a phone. */
const MOST = 9000
/** Pixels between two dots, at the least. Closer ones are a grey haze. */
const CLOSEST = 3.5
/** Pixels along each side of the area under one dot, when a shape is read. */
const FINE = 4
const FULL = 0.84
/** An area that is covered less than this gets no dot. */
const COVERED = 0.18

export interface Paper {
  width: number
  height: number
  /** Whole pixels of the screen, so that dots at rest are all alike. */
  gap: number
  /** Pixels of the screen for each CSS pixel. */
  density: number
  font: { family: string; weight: string; style: string; rtl: boolean }
  paint: (tone: Tone) => number
  /** Light dots on a dark page. */
  onDark: (tone: Tone) => boolean
  ground: string
}

/** Left out, about a hundred dots go from side to side, more on a large screen. */
export function gapFor(width: number, wanted: number | undefined, density: number): number {
  const own = wanted !== undefined && Number.isFinite(wanted) ? wanted : 3.4 + width / 260
  return Math.max(1, Math.round(Math.max(CLOSEST, own) * density)) / density
}

type Pen = CanvasRenderingContext2D

interface Grid {
  columns: number
  rows: number
  gap: number
  left: number
  top: number
}

function gridOf({ width, height, density }: Paper, gap: number): Grid {
  // Room for the swing at the end of a flight.
  const edge = Math.min(width, height) * 0.05
  const columns = Math.max(1, Math.floor((width - 2 * edge) / gap))
  const rows = Math.max(1, Math.floor((height - 2 * edge) / gap))
  const start = (room: number, dots: number) =>
    Math.round(((room - dots * gap) / 2) * density) / density
  return { columns, rows, gap, left: start(width, columns), top: start(height, rows) }
}

function penFor({ columns, rows }: Grid): Pen | null {
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!pen) return null
  pen.canvas.width = columns * FINE
  pen.canvas.height = rows * FINE
  return pen
}

/** How much of the area under each dot is drawn on, from 0 to 1. */
function cover(pixels: ArrayLike<number>, { columns, rows }: Grid): Float32Array {
  const found = new Float32Array(columns * rows)
  const across = columns * FINE
  for (let at = 0; at < across * rows * FINE; at++) {
    const x = at % across
    const y = (at - x) / across
    const dot = Math.floor(y / FINE) * columns + Math.floor(x / FINE)
    found[dot] = (found[dot] ?? 0) + (pixels[at * 4 + 3] ?? 0) / 255 / FINE / FINE
  }
  return found
}

/** The colour under a dot. Letters are drawn in black and have none, but an emoji has its own. */
function colorIn(pixels: ArrayLike<number>, { columns }: Grid, dot: number): number | null {
  const column = dot % columns
  const row = (dot - column) / columns
  let [red, green, blue, all] = [0, 0, 0, 0]
  for (let y = 0; y < FINE; y++) {
    for (let x = 0; x < FINE; x++) {
      const at = ((row * FINE + y) * columns * FINE + column * FINE + x) * 4
      const alpha = pixels[at + 3] ?? 0
      red += (pixels[at] ?? 0) * alpha
      green += (pixels[at + 1] ?? 0) * alpha
      blue += (pixels[at + 2] ?? 0) * alpha
      all += alpha
    }
  }
  if (all === 0 || Math.max(red, green, blue) / all < 40) return null
  return Math.round(red / all) | (Math.round(green / all) << 8) | (Math.round(blue / all) << 16)
}

/** Dots for the areas whose size is not 0. */
function cloudOf(
  { columns, gap, left, top }: Grid,
  size: ArrayLike<number>,
  colorOf: (dot: number) => number,
): Cloud {
  const x: number[] = []
  const y: number[] = []
  const radius: number[] = []
  const color: number[] = []
  for (let dot = 0; dot < size.length; dot++) {
    const share = size[dot] ?? 0
    if (share <= 0) continue
    const column = dot % columns
    x.push(left + (column + 0.5) * gap)
    y.push(top + ((dot - column) / columns + 0.5) * gap)
    radius.push((share * gap) / 2)
    color.push(colorOf(dot))
  }
  return {
    x: Float32Array.from(x),
    y: Float32Array.from(y),
    radius: Float32Array.from(radius),
    color: Uint32Array.from(color),
  }
}

/** Letters as people count them, so that an accent or an emoji is never cut in two. */
const lettersIn = (text: string): string[] =>
  typeof Intl.Segmenter === 'function'
    ? Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment)
    : Array.from(text)

/** Scripts whose words get a hyphen where they are broken. */
const HYPHENS = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]$/u

/** Where a word may be broken: nowhere, after a sign such as `-` or `/`, or between any letters. */
type Breaks = 'never' | 'signs' | 'letters'

/** Parts a word into pieces that fit, or that are as short as they may be. */
function pieces(
  word: string,
  widthOf: (text: string) => number,
  room: number,
  breaks: Breaks,
): string[] {
  const found: string[] = []
  let line = ''
  let used = 0
  for (const part of word.match(/[^-/_.@]+[-/_.@]*|[-/_.@]+/g) ?? []) {
    const width = widthOf(part)
    if (used + width <= room) {
      line += part
      used += width
      continue
    }
    if (line) found.push(line)
    line = ''
    used = 0
    if (breaks === 'signs') {
      line = part
      used = width
      continue
    }
    for (const letter of lettersIn(part)) {
      const width = widthOf(letter)
      const sign = HYPHENS.test(line) ? '-' : ''
      if (line && used + width + widthOf(sign) > room) {
        found.push(line + (HYPHENS.test(letter) ? sign : ''))
        line = ''
        used = 0
      }
      line += letter
      used += width
    }
  }
  return [...found, line]
}

/**
 * Parts words into lines so that they can be as large as possible in a box of this shape. A
 * word that is longer than a line goes on in the next one if it may be broken.
 */
export function wrap(
  words: readonly string[],
  measure: (text: string) => number,
  shape: number,
  breaks: Breaks = 'never',
): string[] {
  const known = new Map<string, number>()
  const widthOf = (text: string) => {
    const width = known.get(text) ?? measure(text)
    known.set(text, width)
    return width
  }
  const widths = words.map(widthOf)
  const space = widthOf(' ')
  const fill = (room: number): string[] => {
    const lines: string[] = []
    let line = ''
    let used = 0
    words.forEach((word, i) => {
      const width = widths[i] ?? 0
      if (line && used + space + width > room) {
        lines.push(line)
        line = ''
        used = 0
      }
      if (breaks !== 'never' && width > room) {
        const parts = pieces(word, widthOf, room, breaks)
        line = parts.pop() ?? ''
        used = widthOf(line)
        lines.push(...parts)
        return
      }
      used += (line ? space : 0) + width
      line = line ? `${line} ${word}` : word
    })
    return line ? [...lines, line] : lines
  }
  const longest = (lines: readonly string[]) =>
    lines.reduce((most, line) => Math.max(most, widthOf(line)), 1)
  let best: string[] = []
  let largest = 0
  // The narrowest box for each number of lines: more lines never need more width.
  const all = widths.reduce((sum, width) => sum + width + space, 0)
  for (let count = 1; count <= Math.min(breaks === 'never' ? words.length : 12, 12); count++) {
    let low = 0
    let high = all
    for (let i = 0; i < 14; i++) {
      const middle = (low + high) / 2
      if (fill(middle).length <= count) high = middle
      else low = middle
    }
    const lines = fill(high)
    // A line is about as high as its font is large, and `widthOf` measures at a size of 1.
    const size = Math.min(shape / longest(lines), 1 / lines.length)
    if (size > largest * 1.02) {
      largest = size
      best = lines
    }
  }
  return best
}

/** Longer text could not be read in dots. */
const LONGEST = 240
const MEASURE = 100
/** The size of the font in dots, at the least, for letters that people can read. */
const LEGIBLE = 8
/** The same for scripts with many lines in one letter. */
const DENSE = 14
const SIMPLE = /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Common}\p{M}]*$/u

/** Draws nothing and returns false for text that nobody could read in so few dots. */
function drawText(pen: Pen, text: string, font: Paper['font']): boolean {
  const { width, height } = pen.canvas
  const fontAt = (size: number) => `${font.style} ${font.weight} ${size}px ${font.family}`
  pen.font = fontAt(MEASURE)
  pen.direction = font.rtl ? 'rtl' : 'ltr'
  pen.textAlign = 'left'
  const all = text.normalize('NFC').trim()
  if (all.length > LONGEST) return false
  const fitted = (lines: readonly string[]) => {
    const sizes = lines.map((line) => pen.measureText(line))
    const most = (read: (size: TextMetrics) => number) =>
      sizes.reduce((n, size) => Math.max(n, read(size)), 0)
    const above = most((size) => size.actualBoundingBoxAscent)
    const below = most((size) => size.actualBoundingBoxDescent)
    const lineHeight = above + below + MEASURE * 0.14
    const widest = most((size) => size.actualBoundingBoxLeft + size.actualBoundingBoxRight)
    const tall = lineHeight * (lines.length - 1) + above + below
    const scale = widest === 0 || tall === 0 ? 0 : Math.min(width / widest, height / tall)
    return { lines, above, lineHeight, tall, scale }
  }
  const words = (breaks: Breaks) =>
    wrap(all.split(/\s+/), (part) => pen.measureText(part).width / MEASURE, width / height, breaks)
  const least = ((SIMPLE.test(all) ? LEGIBLE : DENSE) * FINE) / MEASURE
  const kept = all.includes('\n')
  let best = fitted(kept ? all.split('\n').map((line) => line.trim()) : words('never'))
  // Nothing in it can be seen, such as a space.
  if (best.scale === 0) return true
  if (best.scale < least && !kept) best = fitted(words('signs'))
  if (best.scale < least && !kept) best = fitted(words('letters'))
  if (best.scale < least) return false
  const { lines, above, lineHeight, tall, scale } = best
  pen.font = fontAt(MEASURE * scale)
  const top = (height - tall * scale) / 2
  lines.forEach((line, i) => {
    const { actualBoundingBoxLeft: before, actualBoundingBoxRight: after } = pen.measureText(line)
    // By what is drawn and not by what is counted, so that a leaning letter is in the middle too.
    const x = (width - before - after) / 2 + before
    pen.fillText(line, x, top + (lineHeight * i + above) * scale)
  })
  return true
}

/** Four numbers, or a box of 24 as most icons have. */
export function readViewBox(text = ''): [number, number, number, number] {
  const [x = 0, y = 0, width = 0, height = 0] = text
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  const good = [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0
  return good ? [x, y, width, height] : [0, 0, 24, 24]
}

function drawPath(pen: Pen, path: string, viewBox: string | undefined, stroke?: number): void {
  const [x, y, wide, tall] = readViewBox(viewBox)
  const { width, height } = pen.canvas
  const scale = Math.min(width / wide, height / tall)
  pen.translate((width - wide * scale) / 2, (height - tall * scale) / 2)
  pen.scale(scale, scale)
  pen.translate(-x, -y)
  const line = new Path2D(path)
  if (stroke !== undefined && stroke > 0) {
    pen.lineWidth = stroke
    pen.lineCap = pen.lineJoin = 'round'
    pen.stroke(line)
  } else pen.fill(line)
}

function readImage(
  image: HTMLImageElement,
  grid: Grid,
  paper: Paper,
  color: Tone | 'own',
): Cloud | null {
  const pen = penFor(grid)
  if (!pen) return null
  const { width, height } = pen.canvas
  // An SVG without a size of its own has none here, and fills the box.
  const wide = image.naturalWidth || width
  const tall = image.naturalHeight || height
  const scale = Math.min(width / wide, height / tall)
  const place = [
    (width - wide * scale) / 2,
    (height - tall * scale) / 2,
    wide * scale,
    tall * scale,
  ] as const
  pen.drawImage(image, ...place)
  // Throws for a picture from another address, which keeps its pixels to itself.
  const there = cover(pen.getImageData(0, 0, width, height).data, grid)
  pen.globalCompositeOperation = 'destination-over'
  pen.fillStyle = paper.ground
  pen.fillRect(0, 0, width, height)
  const read = sample(pen.getImageData(0, 0, width, height).data, grid.columns, grid.rows, FINE)
  const own = color === 'own'
  const onDark = paper.onDark(own ? 'ink' : color)
  const seen = there.map((n, dot) => (n > 0.5 ? (read.light[dot] ?? 0) : -1))
  const tones = new Uint32Array(seen.length).fill(paper.paint(own ? 'ink' : color))
  let light = read.light
  if (own) {
    light = light.map((_, dot) => {
      const [red = 0, green = 0, blue = 0] = read.color.subarray(dot * 3, dot * 3 + 3)
      const { light, full } = ownColor([red, green, blue], onDark)
      tones[dot] = full[0] | (full[1] << 8) | (full[2] << 16)
      return light
    })
  } else {
    const inside = stretch(seen.filter((n) => n >= 0))
    let next = 0
    light = seen.map((n) => (n < 0 ? 0 : (inside[next++] ?? 0)))
  }
  const sizes = light.map((n, dot) => {
    const size = sizeOf(n, onDark)
    // The darkest parts are empty, so that what the picture shows has a shape to fly to.
    return (seen[dot] ?? -1) < 0 || size < 0.2 ? 0 : size
  })
  return cloudOf(grid, sizes, (dot) => tones[dot] ?? 0)
}

function readPoints(
  points: (box: DotMorphBox) => Iterable<DotMorphPoint>,
  paper: Paper,
  tone: Tone,
): Cloud {
  const { width, height, gap } = paper
  const x: number[] = []
  const y: number[] = []
  const radius: number[] = []
  const color: number[] = []
  for (const point of points({ width, height, gap })) {
    if (x.length >= MOST) break
    const { size = FULL } = point
    if (![point.x, point.y, size].every(Number.isFinite) || size <= 0) continue
    x.push(Math.min(2 * width, Math.max(-width, point.x)))
    y.push(Math.min(2 * height, Math.max(-height, point.y)))
    radius.push((Math.min(6, size) * gap) / 2)
    color.push(paper.paint(point.color ?? tone))
  }
  return {
    x: Float32Array.from(x),
    y: Float32Array.from(y),
    radius: Float32Array.from(radius),
    color: Uint32Array.from(color),
  }
}

/**
 * Reads a shape into dots, or says `words` for text that has to be shown as it is, because dots
 * could not write it so that people can read it. Throws when a picture may not be read or a
 * function fails. A picture comes loaded in `image`.
 */
export function readShape(
  shape: DotMorphShape,
  color: Tone | 'own',
  paper: Paper,
  image: HTMLImageElement | null,
): Cloud | 'words' | null {
  const tone = color === 'own' ? 'ink' : color
  if ('points' in shape) return readPoints(shape.points, paper, tone)
  // Too many dots become fewer and a little larger ones.
  for (let gap = paper.gap; ; gap = (Math.ceil(gap * paper.density) + 1) / paper.density) {
    const grid = gridOf(paper, gap)
    if (grid.columns * grid.rows > MOST * 6) continue
    let cloud: Cloud | null
    if ('src' in shape) cloud = image ? readImage(image, grid, paper, color) : null
    else {
      const pen = penFor(grid)
      if (!pen) return null
      if ('text' in shape) {
        if (!drawText(pen, shape.text, paper.font)) return 'words'
      } else drawPath(pen, shape.path, shape.viewBox, shape.stroke)
      const { data } = pen.getImageData(0, 0, pen.canvas.width, pen.canvas.height)
      const paint = paper.paint(tone)
      const sizes = cover(data, grid).map((n) => (n < COVERED ? 0 : FULL * Math.sqrt(n)))
      cloud = cloudOf(grid, sizes, (dot) => colorIn(data, grid, dot) ?? paint)
    }
    if (!cloud || cloud.x.length <= MOST) return cloud
  }
}
