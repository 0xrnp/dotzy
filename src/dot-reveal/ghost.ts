import { tonesOf } from '../dot-morph/tones'
import type { Tone } from '../engine/wire'

/** What is in a box, as dots where its words, pictures and edges are. */
export interface Ghost {
  gap: number
  x: Float32Array
  y: Float32Array
  radius: Float32Array
  /** The place of its colour in `tones`. */
  tone: Uint8Array
  tones: Tone[]
}

/** Dots at the most, and pixels between two of them at the least. */
const MOST = 5200
const CLOSEST = 5
/** Words that are drawn one by one. A longer text is shown by its lines. */
const MOST_WORDS = 700
/** Further apart than this, they make no picture of what is very large. */
const WIDEST = 14
/** An area that is covered less than this gets no dot. */
const COVERED = 0.09

type Ink = CanvasRenderingContext2D

function inkOf(width: number, height: number): Ink | null {
  const ink = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  if (!ink) return null
  ink.canvas.width = width
  ink.canvas.height = height
  return ink
}

/** False for a picture from another address, which keeps its pixels to itself. */
function readable(picture: CanvasImageSource): boolean {
  const probe = inkOf(1, 1)
  if (!probe) return false
  try {
    probe.drawImage(picture, 0, 0, 1, 1)
    probe.getImageData(0, 0, 1, 1)
    return true
  } catch {
    return false
  }
}

const seen = (color: string) => color !== 'transparent' && !/[,/]\s*0(\.0+)?\)$/.test(color)

/** True for what is only for screen readers, such as `dz-hidden`, and all in it. */
function clipped(element: Element): boolean {
  const { clipPath, overflow } = getComputedStyle(element)
  if (clipPath === 'inset(50%)') return true
  if (overflow !== 'hidden' && overflow !== 'clip') return false
  const { width, height } = element.getBoundingClientRect()
  return width <= 1 || height <= 1
}

/** Draws the box again, roughly: pictures, edges and words, in the colours that they have. */
function trace(ink: Ink, box: HTMLElement, scale: number): void {
  const { left, top, width } = box.getBoundingClientRect()
  // The page can show it larger or smaller than it is.
  const size = (box.clientWidth / (width || 1)) * scale
  ink.scale(size, size)
  ink.translate(-left, -top)
  const all = document.createTreeWalker(
    box,
    NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
    (node) =>
      node instanceof Element && clipped(node)
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  )
  const range = document.createRange()
  let words = 0
  for (let node = all.nextNode(); node; node = all.nextNode()) {
    if (node instanceof Element) {
      const { x, y, width, height } = node.getBoundingClientRect()
      if (width < 2 || height < 2) continue
      const style = getComputedStyle(node)
      if (style.visibility === 'hidden') continue
      if (
        (node instanceof HTMLImageElement && node.complete && node.naturalWidth > 0) ||
        (node instanceof HTMLCanvasElement && node.width > 0 && node.height > 0)
      ) {
        if (readable(node)) ink.drawImage(node, x, y, width, height)
        continue
      }
      if (seen(style.backgroundColor)) {
        ink.fillStyle = style.backgroundColor
        ink.fillRect(x, y, width, height)
      }
      for (const { side, at, size } of [
        { side: 'Top', at: [x, y], size: [width, 3] },
        { side: 'Bottom', at: [x, y + height - 3], size: [width, 3] },
        { side: 'Left', at: [x, y], size: [3, height] },
        { side: 'Right', at: [x + width - 3, y], size: [3, height] },
      ] as const) {
        if (
          style[`border${side}Style`] === 'none' ||
          !Number.parseFloat(style[`border${side}Width`])
        )
          continue
        ink.fillStyle = style[`border${side}Color`]
        ink.fillRect(at[0], at[1], size[0], size[1])
      }
      continue
    }
    const text = node.nodeValue ?? ''
    const parent = node.parentElement
    if (!parent || !text.trim()) continue
    const style = getComputedStyle(parent)
    if (style.visibility === 'hidden') continue
    ink.fillStyle = style.color
    if (words > MOST_WORDS) {
      range.selectNodeContents(node)
      for (const { x, y, width, height } of range.getClientRects())
        ink.fillRect(x, y + height * 0.36, width, height * 0.3)
      continue
    }
    ink.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    ink.direction = style.direction === 'rtl' ? 'rtl' : 'ltr'
    ink.textAlign = 'left'
    const { fontBoundingBoxAscent: up = 0, fontBoundingBoxDescent: down = 0 } = ink.measureText('x')
    for (const word of text.matchAll(/\S+/g)) {
      words++
      range.setStart(node, word.index)
      range.setEnd(node, word.index + word[0].length)
      const { x, y, width, height } = range.getBoundingClientRect()
      if (width < 1) continue
      const foot = y + (height * up) / (up + down || 1)
      ink.fillText(word[0], x, foot, width * 1.02)
    }
  }
}

interface Cell {
  x: number
  y: number
  covered: number
  red: number
  green: number
  blue: number
}

function cellsOf(box: HTMLElement, gap: number): Cell[] | null {
  const { clientWidth: width, clientHeight: height } = box
  // A few pixels for each dot are enough, and a page can be long.
  const each = Math.max(1, Math.round(Math.min(4, gap)))
  const columns = Math.floor(width / gap)
  const rows = Math.floor(height / gap)
  if (columns === 0 || rows === 0) return null
  const ink = inkOf(columns * each, rows * each)
  if (!ink) return null
  trace(ink, box, each / gap)
  const { data } = ink.getImageData(0, 0, columns * each, rows * each)
  const found: Cell[] = []
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      let [red, green, blue, all] = [0, 0, 0, 0]
      for (let y = 0; y < each; y++)
        for (let x = 0; x < each; x++) {
          const at = ((row * each + y) * columns * each + column * each + x) * 4
          const alpha = data[at + 3] ?? 0
          red += (data[at] ?? 0) * alpha
          green += (data[at + 1] ?? 0) * alpha
          blue += (data[at + 2] ?? 0) * alpha
          all += alpha
        }
      const covered = all / 255 / each ** 2
      if (covered < COVERED) continue
      found.push({
        x: (column + 0.5) * gap,
        y: (row + 0.5) * gap,
        covered,
        red: red / all,
        green: green / all,
        blue: blue / all,
      })
    }
  return found
}

/** Reads what a box shows into dots. `color` paints all of them alike. */
export function ghostOf(box: HTMLElement, color: Tone | undefined): Ghost | null {
  const { clientWidth: width, clientHeight: height } = box
  if (width === 0 || height === 0) return null
  // Not more areas than can be read quickly, on a long page either.
  let gap = Math.max(CLOSEST, Math.sqrt((width * height) / 60_000))
  let cells = cellsOf(box, gap)
  for (let i = 0; i < 3 && cells && cells.length > MOST; i++) {
    gap *= Math.sqrt(cells.length / MOST) * 1.02
    cells = cellsOf(box, gap)
  }
  if (!cells || gap > WIDEST) return null
  const own = color === undefined ? tonesOf(cells) : cells.map(() => color)
  const known = new Map([...new Set(own)].map((tone, i) => [tone, i]))
  return {
    gap,
    x: Float32Array.from(cells, ({ x }) => x),
    y: Float32Array.from(cells, ({ y }) => y),
    radius: Float32Array.from(
      cells,
      ({ covered }) => gap * (0.2 + 0.28 * Math.sqrt(Math.min(1, covered))),
    ),
    tone: Uint8Array.from(own, (tone) => known.get(tone) ?? 0),
    tones: [...known.keys()],
  }
}
