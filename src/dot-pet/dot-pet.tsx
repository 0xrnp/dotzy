import {
  type HTMLAttributes,
  type MouseEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { AHEAD, type Animal, compose } from './animal'
import { BIRD } from './bird'
import { CAT } from './cat'
import { DOG } from './dog'
import { FROG } from './frog'
import { type DotPetPicture, ownAnimal, readPictures } from './own'
import { BIG, type DotPetMood, FAINT, MOODS, Pet, posterOf, SMALL } from './pet'
import { ACCENT, COAT, SHADE } from './picture'
import './dot-pet.css'

const KINDS = { cat: CAT, dog: DOG, bird: BIRD, frog: FROG } as const

export type DotPetKind = keyof typeof KINDS

/** Each gets the name, as in "Miso" or "the cat". */
export interface DotPetMessages {
  /** What the button is called. */
  stroke: (name: string) => string
  /** Said after a press. */
  stroked: (name: string) => string
  happy: (name: string) => string
  busy: (name: string) => string
  worried: (name: string) => string
  asleep: (name: string) => string
}

const begin = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const MESSAGES: DotPetMessages = {
  stroke: (name) => `Stroke ${name}`,
  stroked: (name) => begin(`${name} likes that`),
  happy: (name) => begin(`${name} is happy`),
  busy: (name) => begin(`${name} is busy`),
  worried: (name) => begin(`${name} is worried`),
  asleep: (name) => begin(`${name} is asleep`),
}

export interface DotPetProps extends Omit<HTMLAttributes<HTMLElement>, 'children' | 'color'> {
  /** Which animal. Each has habits of its own. */
  kind?: DotPetKind | undefined
  /** What it is called, for the button and for screen readers. Left out, it is "the cat". */
  name?: string | undefined
  /**
   * Shows the state of something on the page: `busy` works until it is over, `happy` cheers,
   * `worried` is for trouble. Left out, it does what it likes.
   */
  mood?: DotPetMood | undefined
  /** Walks along the lower edge of its box to the pointer. The box is as wide as there is room. */
  walks?: boolean | undefined
  /** Only a picture: no button, and hidden from screen readers. */
  decorative?: boolean | undefined
  /** Whole pixels from one dot to the next, 2 or more. A cat is 21 dots high. */
  size?: number | undefined
  /** The coat: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /**
   * An animal of your own instead of `kind`, drawn as text: `#` a dot, `+` a small one, `o` one in
   * the accent colour, `@` an eye, `_` a gap, `.` nothing. One picture, or one for each mood.
   */
  picture?: DotPetPicture | undefined
  /** What is said. */
  messages?: Partial<DotPetMessages> | undefined
}

/** Milliseconds that the words for a press stay. */
const SAID_FOR = 2400

/** Also when the page makes new objects of the same pictures in every render. */
function useAnimal(kind: DotPetKind, picture: DotPetPicture | undefined): Animal {
  const read = picture == null ? null : readPictures(picture)
  const written = JSON.stringify(read?.drawn ?? {})
  const own = useMemo(() => ownAnimal(JSON.parse(written)), [written])
  const problems = read?.problems.join('\n') ?? ''
  useEffect(() => {
    if (problems && inDevelopment()) console.error(`DotPet: ${problems}`)
  }, [problems])
  return own ?? (Object.hasOwn(KINDS, kind) ? KINDS[kind] : CAT)
}

/** A small animal of dots that looks at the pointer, has habits of its own, and can be stroked. */
export function DotPet({
  kind = 'cat',
  name,
  mood: asked,
  walks = false,
  decorative = false,
  size = 3,
  color = 'ink',
  picture,
  messages,
  className,
  ...rest
}: DotPetProps) {
  const animal = useAnimal(kind, picture)
  const mood = MOODS.find((known) => known === asked)
  const gap = Math.min(40, Math.max(2, Math.round(size) || 3))
  const live = useLive()
  const wasThere = useRef(!live)
  const { motion, revision } = useDotzy()
  const seed = useId()
  const box = useRef<HTMLSpanElement>(null)
  // Another one when `decorative` changes, and then the pet has to move into it.
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const pet = useRef<Pet | null>(null)

  const options = { animal, color, mood, gap, motion, walks }
  const latest = useRef(options)
  latest.current = options

  // Before the browser paints, so that the dots of the server are never gone.
  useLayoutEffect(() => {
    const body = canvas?.parentElement
    if (!canvas || !box.current || !body) return
    const made = new Pet(
      canvas,
      { body, box: box.current, seed, wasThere: wasThere.current },
      latest.current,
    )
    pet.current = made
    wasThere.current = false
    const notice = ({ clientX, clientY }: PointerEvent) => made.notice(clientX, clientY)
    // A finger that only presses never moves.
    addEventListener('pointermove', notice, { passive: true })
    addEventListener('pointerdown', notice, { passive: true })
    return () => {
      removeEventListener('pointermove', notice)
      removeEventListener('pointerdown', notice)
      made.destroy()
      pet.current = null
    }
  }, [canvas, seed])

  useEffect(() => {
    pet.current?.update({ animal, color, mood, gap, motion, walks })
  }, [animal, color, mood, gap, motion, walks])
  useEffect(() => pet.current?.refresh(revision), [revision])

  const [stroked, setStroked] = useState(0)
  useEffect(() => {
    if (stroked === 0) return
    const timer = setTimeout(() => setStroked(0), SAID_FOR)
    return () => clearTimeout(timer)
  }, [stroked])

  const words = { ...MESSAGES, ...messages }
  const called = name || animal.called
  const inside = live ? (
    <canvas ref={setCanvas} />
  ) : (
    <Still animal={animal} mood={mood} gap={gap} color={color} />
  )
  const look = {
    className: 'dz-dot-pet-body',
    style: { width: animal.columns * gap, height: animal.rows * gap, ...rest.style },
  }
  return (
    <span
      ref={box}
      className={className ? `dz-dot-pet ${className}` : 'dz-dot-pet'}
      data-walks={walks || undefined}
      data-mood={mood}
      data-decorative={decorative || undefined}
    >
      {decorative ? (
        <span aria-hidden="true" {...rest} {...look}>
          {inside}
        </span>
      ) : (
        <>
          <button
            type="button"
            aria-label={words.stroke(called)}
            {...rest}
            {...look}
            onClick={(event: MouseEvent<HTMLElement>) => {
              rest.onClick?.(event)
              if (event.defaultPrevented) return
              pet.current?.stroke()
              setStroked((times) => times + 1)
            }}
          >
            {inside}
          </button>
          <span role="status" className="dz-hidden">
            {mood ? words[mood](called) : null}
          </span>
          {/* On its own, or the mood would be said again after every stroke. */}
          <span role="status" className="dz-hidden">
            {stroked > 0 ? words.stroked(called) : null}
          </span>
        </>
      )}
    </span>
  )
}

interface StillProps {
  animal: Animal
  mood: DotPetMood | undefined
  gap: number
  color: Tone
}

/** The same dots without scripts. */
function Still({ animal, mood, gap, color }: StillProps) {
  const { columns, rows } = animal
  const [pose, , glance] = posterOf(animal, mood)
  const [x, y] = glance?.look ?? [0, 0]
  const { cells } = compose(animal, pose, {
    ...AHEAD,
    eyes: glance?.eyes ?? AHEAD.eyes,
    x,
    y,
    head: glance?.head ?? 0,
  })
  const path = (wanted: number) => {
    let dots = ''
    cells.forEach((code, dot) => {
      if (code === wanted) dots += `M${(dot % columns) + 0.5} ${Math.floor(dot / columns) + 0.5}h0`
    })
    return dots
  }
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${columns} ${rows}`}
      width={columns * gap}
      height={rows * gap}
    >
      <path d={path(COAT)} stroke={cssColor(color)} strokeWidth={BIG} />
      <path d={path(SHADE)} stroke={cssColor(color)} strokeWidth={SMALL} strokeOpacity={FAINT} />
      <path d={path(ACCENT)} stroke={cssColor('accent')} strokeWidth={BIG} />
    </svg>
  )
}
