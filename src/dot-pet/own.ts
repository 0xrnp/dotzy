import type { Animal, Movement } from './animal'
import type { DotPetMood } from './pet'
import { parse, problemOf } from './picture'

/** Pictures for the moods that should have one. The others are made from `sit`. */
export type DotPetPictures = { sit: string } & Partial<Record<DotPetMood, string>>

export type DotPetPicture = string | DotPetPictures

const POSES = ['sit', 'happy', 'busy', 'worried', 'asleep'] as const

type Drawn = Partial<Record<(typeof POSES)[number], string>>

/** The pictures of a page and what is wrong with them, whatever it was that the page sent. */
export function readPictures(picture: unknown): { drawn: Drawn; problems: string[] } {
  const drawn: Drawn = {}
  const problems: string[] = []
  for (const pose of POSES) {
    let text: unknown
    try {
      text =
        typeof picture !== 'string'
          ? Reflect.get(Object(picture), pose)
          : pose === 'sit'
            ? picture
            : undefined
    } catch {
      // It stays without a picture.
    }
    if (pose !== 'sit' && text === undefined) continue
    const problem = problemOf(text)
    if (problem) problems.push(`The picture "${pose}" cannot be used: ${problem}.`)
    else if (typeof text === 'string') drawn[pose] = text
  }
  return { drawn, problems }
}

/** An animal from the pictures of a page. `null` when there is none of how it sits. */
export function ownAnimal(drawn: Drawn): Animal | null {
  const good = POSES.filter((pose) => drawn[pose] !== undefined)
  if (!good.includes('sit')) return null
  const parts = Object.fromEntries(good.map((pose) => [pose, drawn[pose] ?? '']))
  const sizes = good.map((pose) => ({ pose, ...parse(drawn[pose] ?? '') }))
  const columns = sizes.reduce((most, size) => Math.max(most, size.columns), 0)
  const rows = sizes.reduce((most, size) => Math.max(most, size.rows), 0)
  const poses = Object.fromEntries(
    sizes.map(({ pose, columns: wide, rows: high }) => [
      pose,
      { [pose]: [Math.floor((columns - wide) / 2), rows - high] as const },
    ]),
  )
  const has = (pose: (typeof POSES)[number]) => (good.includes(pose) ? pose : 'sit')
  const middle = Math.floor(columns / 2)
  const hop: Movement = [
    ['sit', 0.3, { eyes: 'arc', jump: 3 }],
    ['sit', 0.1, { eyes: 'arc' }],
  ]
  const heart = { eyes: 'arc', sends: ['heart', middle, 0] } as const
  return {
    called: 'the pet',
    columns,
    rows,
    parts,
    poses,
    pace: 14,
    movements: {
      busy: [
        [has('busy'), 0.34, { jump: 2 }],
        [has('busy'), 0.16],
        [has('busy'), 0.34, { jump: 2 }],
        [has('busy'), 0.6],
      ],
      happy: [
        [has('happy'), 2.4, { eyes: 'arc' }],
        [has('happy'), 0.3, { ...heart, jump: 3 }],
      ],
      worried: [
        [has('worried'), 1.4, { sends: ['drop', columns - 2, 1] }],
        [has('worried'), 0.8, { look: [-1, 0] }],
        [has('worried'), 0.8, { look: [1, 0] }],
      ],
      asleep: [
        [has('asleep'), 3.2, { eyes: 'bowl', sends: ['z', middle, 0] }],
        [has('asleep'), 1.4, { eyes: 'bowl' }],
      ],
      cheers: [
        [has('happy'), 0.4, { eyes: 'arc', jump: 6, sends: ['spark', middle, 1] }],
        [has('happy'), 0.1, { eyes: 'arc' }],
        [has('happy'), 0.4, { ...heart, jump: 6 }],
      ],
      frightened: [[has('worried'), 0.2, { jump: 3 }]],
      liesDown: [
        ['sit', 0.8, { eyes: 'half' }],
        ['sit', 0.6, { eyes: 'line' }],
      ],
      wakes: [
        [has('asleep'), 0.5, { eyes: 'peek' }],
        ['sit', 0.3, { eyes: 'half' }],
      ],
      stroked: [['sit', 0.3, heart], ...hop, ['sit', 0.4, { eyes: 'arc' }]],
      walks: [
        ['sit', 0.26, { jump: 3 }],
        ['sit', 0.1],
      ],
      jumps: [
        ['sit', 0.4, { look: [0, -1] }],
        ['sit', 0.46, { look: [0, -1], jump: 8 }],
        ['sit', 0.2],
      ],
    },
    habits: [
      [
        ['sit', 0.24, { jump: 2 }],
        ['sit', 0.1],
        ['sit', 0.24, { jump: 2 }],
      ],
      [
        ['sit', 0.7, { look: [-1, 0] }],
        ['sit', 0.7, { look: [1, 0] }],
      ],
    ],
  }
}
