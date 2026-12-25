import { type Cells, type Eyes, mirror, parse, paste, withEyes } from './picture'
import type { SparkName } from './sparks'

/** The parts of the animal, from the back to the front, and where their left upper corners are. */
export type Layers<Part extends string = string> = {
  readonly [Name in Part]?: readonly [column: number, row: number]
}

export interface Glance {
  eyes?: Eyes | undefined
  /** Dots that the eyes look to the right and down: -1, 0 or 1. */
  look?: readonly [x: number, y: number] | undefined
  /** Turns the head to the left with -1, or to the right with 1. */
  head?: number | undefined
  /** Leaves the ground for this moment, and is this many dots high in the middle of it. */
  jump?: number | undefined
  /** The dots take most of the moment to change, as in a breath. */
  slow?: boolean | undefined
  /** Small dots that leave from here. */
  sends?: readonly [spark: SparkName, column: number, row: number] | undefined
}

/** One moment of a movement: a pose, and the seconds until the next one. */
export type Beat<Pose extends string = string> = readonly [
  pose: Pose,
  seconds: number,
  glance?: Glance,
]

export type Movement = readonly Beat[]

/** What every animal can do. The rest are habits of its own. */
export interface Movements {
  /** These four go on for as long as the mood does. A page without movement shows their first pose. */
  busy: Movement
  happy: Movement
  worried: Movement
  asleep: Movement
  /** How it gets there, once. */
  cheers: Movement
  frightened: Movement
  liesDown: Movement
  wakes: Movement
  stroked: Movement
  /** One round of steps. */
  walks: Movement
  jumps: Movement
}

export interface Animal {
  /** What it is called without a name of its own. */
  called: string
  columns: number
  rows: number
  /** `head` becomes `turned` when it looks to the side. That one is drawn as it looks to the right. */
  parts: Readonly<Record<string, string>>
  /** `sit` is where everything begins and ends. In a pose that begins with it, it looks around. */
  poses: Readonly<Record<string, Layers>>
  movements: Movements
  /** What it does by itself now and then, one after the other. */
  habits: readonly Movement[]
  /** Dots that it goes in a second when it walks. */
  pace: number
}

/** Checks that every part and every pose that is named is also drawn. */
export const animal = <Part extends string, Pose extends string>(
  drawn: Omit<Animal, 'parts' | 'poses' | 'movements' | 'habits'> & {
    parts: Readonly<Record<Part, string>>
    poses: Readonly<Record<Pose, Layers<NoInfer<Part>>>>
    movements: { [Name in keyof Movements]: readonly Beat<NoInfer<Pose>>[] }
    habits: readonly (readonly Beat<NoInfer<Pose>>[])[]
  },
): Animal => drawn

export interface Look {
  eyes: Eyes
  /** Where the eyes look: -1, 0 or 1 dots to the right and down. */
  x: number
  y: number
  /** Where the head looks: -1, 0 or 1. */
  head: number
  /** It stands the other way round, to the left. */
  flipped: boolean
}

export const AHEAD: Look = { eyes: 'open', x: 0, y: 0, head: 0, flipped: false }

const parsed = new WeakMap<Animal, Map<string, Cells>>()

function partOf(animal: Animal, name: string): Cells {
  let known = parsed.get(animal)
  if (!known) {
    known = new Map()
    parsed.set(animal, known)
  }
  let cells = known.get(name)
  if (!cells) {
    cells = parse(animal.parts[name] ?? '')
    known.set(name, cells)
  }
  return cells
}

/** All dots of the animal in a pose. */
export function compose(animal: Animal, pose: string, look: Look = AHEAD): Cells {
  const { columns, rows } = animal
  const all: Cells = { columns, rows, cells: new Uint8Array(columns * rows) }
  // Everything is drawn as it stands to the right, and turned round as a whole in the end.
  const side = look.flipped ? -1 : 1
  const head = look.head * side
  for (const [name, place] of Object.entries(animal.poses[pose] ?? animal.poses.sit ?? {})) {
    if (!place) continue
    const [column, row] = place
    const turns = name === 'head' && head !== 0 && 'turned' in animal.parts
    let part = partOf(animal, turns ? 'turned' : name)
    if (turns && head < 0) part = mirror(part)
    paste(all, withEyes(part, look.eyes, look.x * side, look.y), column, row)
  }
  return look.flipped ? mirror(all) : all
}
