import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, stop } from '../dot-board/canvas.test.helper'
import { Dotzy, type DotzyProps } from '../look/provider'
import { DotPet, type DotPetKind, type DotPetProps } from '.'
import { AHEAD, type Animal, compose } from './animal'
import { BIRD } from './bird'
import { CAT } from './cat'
import { DOG } from './dog'
import { FROG } from './frog'
import { ownAnimal, readPictures } from './own'
import { ABOVE } from './pet'
import { parse, problemOf, withEyes } from './picture'

const ANIMALS: Record<DotPetKind, Animal> = { cat: CAT, dog: DOG, bird: BIRD, frog: FROG }
const animals = Object.entries(ANIMALS)

/** A picture as text, to see in a failing test what it looked like. */
const show = (
  cells: ArrayLike<number>,
  columns: number,
  sign = (n: number) => (n > 0 ? '#' : '.'),
) =>
  Array.from(cells, sign)
    .join('')
    .replace(new RegExp(`.{${columns}}`, 'g'), '$&\n')
const pose = (animal: Animal, name: string, look: Partial<typeof AHEAD> = {}) =>
  show(compose(animal, name, { ...AHEAD, ...look }).cells, animal.columns)

describe('the drawings', () => {
  it.each(animals)('has no mistake in the pictures of the %s', (_, animal) => {
    for (const [name, text] of Object.entries(animal.parts)) {
      expect(problemOf(text), name).toBe('')
      const lines = text.trim().split('\n')
      expect(new Set(lines.map((line) => line.length)).size, `lines of ${name}`).toBe(1)
    }
  })

  it.each(animals)('uses every part and every pose of the %s', (_, animal) => {
    const { habits, movements, parts, poses } = animal
    const beats = [...habits, ...Object.values(movements)].flat()
    const shown = new Set(['sit', ...beats.map(([name]) => name)])
    expect(Object.keys(poses).filter((name) => !shown.has(name))).toEqual([])
    const layers = new Set(['turned', ...Object.values(poses).flatMap((all) => Object.keys(all))])
    expect(Object.keys(parts).filter((name) => !layers.has(name))).toEqual([])
    expect(beats.every(([, seconds]) => seconds > 0)).toBe(true)
  })

  it.each(animals)(
    'lets the %s stand on the ground, and changes the picture for each pose',
    (_, animal) => {
      const all = Object.keys(animal.poses).map((name) => pose(animal, name))
      expect(new Set(all).size).toBe(all.length)
      const { cells } = compose(animal, 'sit')
      expect([...cells.slice(-animal.columns)].some(Boolean)).toBe(true)
    },
  )

  it('moves the eyes, shuts them, and opens only one', () => {
    const face = parse(`
#########
##@###@##
##@###@##
##@###@##
#########`)
    const eyes = (...look: [Parameters<typeof withEyes>[1], number, number]) =>
      show(withEyes(face, ...look).cells, 9, (n) => (n === 1 ? '#' : '.'))
    expect(eyes('open', 0, 0)).toBe('#########\n##.###.##\n##.###.##\n##.###.##\n#########\n')
    expect(eyes('open', 1, -1)).toBe('###.###.#\n###.###.#\n###.###.#\n#########\n#########\n')
    expect(eyes('line', 1, 0)).toBe('#########\n#########\n##.###.##\n#########\n#########\n')
    expect(eyes('arc', 0, 0)).toBe('#########\n##.###.##\n#.#.#.#.#\n#########\n#########\n')
    expect(eyes('peek', 0, 0)).toBe('#########\n#.#.##.##\n##.###.##\n######.##\n#########\n')
  })

  it('says what is wrong with a picture, and where', () => {
    expect(problemOf('##\n#x')).toContain('"x" in line 2, column 2')
    expect(problemOf('...')).toContain('no dots')
    expect(problemOf(`#${'.'.repeat(70)}`)).toContain('64')
    expect(problemOf(7)).toContain('not a text')
    expect(readPictures({ sit: '#@#', busy: '?' }).problems).toHaveLength(1)
    expect(readPictures(null).problems).toHaveLength(1)
    const getter = Object.defineProperty({}, 'sit', {
      get: () => {
        throw new Error('no')
      },
    })
    expect(ownAnimal(readPictures(getter).drawn)).toBeNull()
  })

  it('says that a picture of a million lines is too large, and does not fail over it', () => {
    expect(problemOf('#\n'.repeat(1_000_000))).toContain('64')
    expect(problemOf(`${'\n'.repeat(1_000_000)}#`)).toBe('')
  })

  it('makes every movement from one picture', () => {
    const own = ownAnimal(readPictures('.##.\n#@@#\n####').drawn)
    expect(own?.columns).toBe(4)
    for (const beats of Object.values(own?.movements ?? {}))
      for (const [name] of beats) expect(own?.poses).toHaveProperty(name)
  })
})

let read: ReturnType<typeof fakeCanvases>
beforeEach(() => {
  vi.useFakeTimers()
  read = fakeCanvases()
  // The test browser has no layout: a cat of 75 by 63 pixels in a box of 600, at 100, 100.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const moved = Number(
      /translateX\((-?[\d.]+)px/.exec(this.getAttribute('style') ?? '')?.[1] ?? 0,
    )
    return new DOMRect(100 + moved, 100, 75, 63)
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(75)
})
afterEach(stop)

function setup(props: DotPetProps = {}, page: DotzyProps = {}) {
  const make = (more: DotPetProps = {}, change: DotzyProps = {}) => (
    <Dotzy {...page} {...change}>
      <DotPet {...props} {...more} />
    </Dotzy>
  )
  const view = render(make())
  const animal = ANIMALS[props.kind ?? 'cat']
  /** What is on the canvas now, without the room above. */
  const seen = () =>
    show(
      read(view.container.querySelector('canvas'), animal.columns)
        .slice(ABOVE * animal.columns)
        .map(({ ink }) => (ink > 0.08 ? 1 : 0)),
      animal.columns,
    )
  const above = () =>
    read(view.container.querySelector('canvas'), animal.columns)
      .slice(0, ABOVE * animal.columns)
      .filter(({ ink }) => ink > 0.08).length
  return {
    ...view,
    seen,
    above,
    change: (more: DotPetProps, change?: DotzyProps) => view.rerender(make(more, change)),
  }
}

/** What a screen reader hears. */
const said = () =>
  screen
    .getAllByRole('status')
    .map(({ textContent }) => textContent)
    .join('')

const point = (clientX: number, clientY: number, type = 'pointermove') =>
  act(() => {
    dispatchEvent(new MouseEvent(type, { clientX, clientY }))
  })

describe('DotPet', () => {
  it('is a button with a name, says that it was stroked, and shows a heart', async () => {
    const onClick = vi.fn()
    const { above } = setup({ name: 'Miso', onClick, className: 'mine' })
    await pass(1)
    const button = screen.getByRole('button', { name: 'Stroke Miso' })
    expect(button.parentElement?.className).toBe('dz-dot-pet mine')
    expect(said()).toBe('')
    expect(above()).toBe(0)
    fireEvent.click(button)
    await pass(0.4)
    expect(onClick).toHaveBeenCalledOnce()
    expect(said()).toBe('Miso likes that')
    expect(above()).toBeGreaterThan(0)
    await pass(4)
    expect(said()).toBe('')
    expect(above()).toBe(0)
  })

  it('leaves a press that the page took', async () => {
    const { above } = setup({ onClick: (event) => event.preventDefault() })
    await pass(1)
    fireEvent.click(screen.getByRole('button', { name: 'Stroke the cat' }))
    await pass(0.4)
    expect(above()).toBe(0)
    expect(said()).toBe('')
  })

  it('says its mood in words, and lets the page choose them', () => {
    const { change } = setup({ mood: 'busy' })
    expect(said()).toBe('The cat is busy')
    change({ mood: 'asleep', messages: { asleep: (name) => `${name} schläft` } })
    expect(said()).toBe('the cat schläft')
  })

  it('is only a picture with decorative', () => {
    const { container } = setup({ decorative: true, mood: 'busy' })
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    expect(container.querySelector('.dz-dot-pet-body')?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelector('canvas')).not.toBeNull()
    // The style sheet lets presses through it.
    expect(container.querySelector('.dz-dot-pet')?.hasAttribute('data-decorative')).toBe(true)
  })

  it('looks with its eyes first, and turns its head after them', async () => {
    const { seen } = setup()
    await pass(1)
    expect(seen()).toBe(pose(CAT, 'sit'))
    point(900, 122)
    await pass(0.2)
    expect(seen()).toBe(pose(CAT, 'sit', { x: 1 }))
    await pass(0.4)
    expect(seen()).toBe(pose(CAT, 'sit', { x: 1, head: 1 }))
  })

  it('looks to where a finger was', async () => {
    const { seen } = setup()
    await pass(1)
    point(-400, 122, 'pointerdown')
    await pass(0.2)
    expect(seen()).toBe(pose(CAT, 'sit', { x: -1 }))
  })

  it('falls asleep when nobody is there, opens an eye, and wakes when somebody comes near', async () => {
    const { seen } = setup()
    await pass(120)
    /** Without the upper half, where its dreams rise. */
    const low = (name: string, eyes: (typeof AHEAD)['eyes']) =>
      pose(CAT, name, { eyes }).slice(-11 * 26)
    const sleeping = [low('curl', 'bowl'), low('curlIn', 'bowl')]
    const waking = async (until: (now: string) => boolean) => {
      for (let i = 0; i < 40; i++) {
        if (until(seen().slice(-11 * 26))) return true
        await pass(0.1)
      }
      return false
    }
    expect(await waking((now) => sleeping.includes(now))).toBe(true)
    point(900, 800)
    expect(await waking((now) => now === low('curl', 'peek'))).toBe(true)
    expect(await waking((now) => sleeping.includes(now))).toBe(true)
    point(150, 130)
    expect(await waking((now) => now === low('stretch', 'line'))).toBe(true)
  })

  it('does nothing in a hidden tab, and goes on after', async () => {
    const { seen } = setup({ mood: 'busy' })
    await pass(1)
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await pass(0.5)
    expect(vi.getTimerCount()).toBe(0)
    const before = seen()
    hidden.mockReturnValue('visible')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await pass(0.3)
    expect(seen()).not.toBe(before)
  })

  it.each(['calm', 'off'] as const)('with %s motion changes only with its mood', async (motion) => {
    const { seen, change } = setup({}, { motion })
    await pass(1)
    const still = seen()
    expect(still).toBe(pose(CAT, 'sit'))
    point(900, 122)
    await pass(60)
    expect(seen()).toBe(still)
    expect(vi.getTimerCount()).toBe(0)
    change({ mood: 'worried' })
    await pass(1)
    expect(seen()).toBe(pose(CAT, 'worried'))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('smiles for a moment without movement', async () => {
    const { seen, above } = setup({}, { motion: 'off' })
    await pass(1)
    fireEvent.click(screen.getByRole('button'))
    await pass(0.1)
    expect(seen()).toBe(pose(CAT, 'nod', { eyes: 'arc' }))
    expect(above()).toBeGreaterThan(0)
    await pass(3)
    expect(seen()).toBe(pose(CAT, 'sit'))
    expect(above()).toBe(0)
  })

  const left = () => screen.getByRole('button').getBoundingClientRect().left

  it('walks to the pointer and turns round', async () => {
    const { seen } = setup({ walks: true })
    await pass(1)
    point(400, 60)
    await pass(1)
    expect(left()).toBeGreaterThan(110)
    await pass(8)
    expect(left()).toBeCloseTo(400 - 37, 0)
    // Past the end of its box it cannot go.
    point(9000, 60)
    await pass(12)
    expect(left()).toBe(100 + 600 - 75)
    point(110, 60)
    await pass(1)
    expect(left()).toBeLessThan(620)
    const steps = ['walk1', 'walk2', 'walk3'].map((name) => pose(CAT, name, { flipped: true }))
    await pass(0.05)
    let found = false
    for (let i = 0; i < 20 && !found; i++) {
      found = steps.includes(seen())
      await pass(0.02)
    }
    expect(found).toBe(true)
  })

  it.each(['bird', 'frog'] as const)('a %s hops all the way there and lands', async (kind) => {
    const { container } = setup({ walks: true, kind })
    await pass(1)
    point(400, 122)
    // Not much longer than the way takes, because later it goes for a walk by itself.
    for (let i = 0; i < 90 && Math.abs(left() - 363) > 1; i++) await pass(0.1)
    await pass(0.4)
    expect(left()).toBeCloseTo(400 - 37, 0)
    for (let i = 0; i < 12; i++) {
      expect(container.querySelector('canvas')?.style.transform).toBe('')
      await pass(0.1)
    }
  })

  it('stays where it is without walks, and while the keyboard is on it', async () => {
    const first = setup()
    await pass(1)
    point(500, 122)
    await pass(4)
    expect(left()).toBe(100)
    first.unmount()
    setup({ walks: true })
    await pass(1)
    const button = screen.getByRole('button')
    const matches = button.matches.bind(button)
    vi.spyOn(button, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector),
    )
    point(500, 122)
    await pass(4)
    expect(left()).toBe(100)
  })

  it('shows the same dots on a server, for a mood too', async () => {
    for (const mood of [undefined, 'asleep', 'worried'] as const) {
      const box = document.createElement('div')
      box.innerHTML = renderToString(<DotPet mood={mood} />)
      const cells = new Uint8Array(CAT.columns * CAT.rows)
      for (const path of box.querySelectorAll('path'))
        for (const [, x, y] of (path.getAttribute('d') ?? '').matchAll(/M([\d.]+) ([\d.]+)h0/g))
          cells[Math.floor(Number(y)) * CAT.columns + Math.floor(Number(x))] = 1
      const { seen, unmount } = setup({ mood }, { motion: 'off' })
      expect(show(cells, CAT.columns)).toBe(seen())
      expect(box.querySelector('canvas')).toBeNull()
      unmount()
    }
  })

  it('takes a picture of its own, and keeps the cat when it is wrong', () => {
    const report = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { change } = setup({ picture: '.##.\n#@@#\n####', size: 5 })
    const button = screen.getByRole('button', { name: 'Stroke the pet' })
    expect(button.style.width).toBe('20px')
    expect(report).not.toHaveBeenCalled()
    change({ picture: '.##.\n#!!#', size: Number.NaN })
    expect(screen.getByRole('button', { name: 'Stroke the cat' }).style.width).toBe('75px')
    expect(report).toHaveBeenCalledWith(
      'DotPet: The picture "sit" cannot be used: "!" in line 2, column 2, is not one of the signs . # + o @ _.',
    )
  })

  const walking = ['walk1', 'walk2', 'walk3'].map((name) => pose(CAT, name))
  /** For how many of the next frames it is on its way. */
  const steps = async (seen: () => string) => {
    let count = 0
    for (let i = 0; i < 20; i++) {
      await pass(0.05)
      if (walking.includes(seen())) count++
    }
    return count
  }

  it('sits down when its box gets smaller than its way, or it may not walk any more', async () => {
    const notices: (() => void)[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(notice: () => void) {
          notices.push(notice)
        }
        observe() {}
        disconnect() {}
      },
    )
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
    const { seen, change } = setup({ walks: true })
    await pass(1)
    point(600, 122)
    await pass(1.5)
    expect(await steps(seen)).toBeGreaterThan(5)
    width.mockReturnValue(200)
    for (const notice of notices) notice()
    await pass(0.5)
    expect(left()).toBe(100 + 200 - 75)
    expect(await steps(seen)).toBe(0)

    width.mockReturnValue(600)
    for (const notice of notices) notice()
    point(650, 122)
    await pass(1)
    expect(await steps(seen)).toBeGreaterThan(5)
    change({ walks: false })
    await pass(0.5)
    expect(left()).toBe(100)
    expect(await steps(seen)).toBe(0)
  })

  it('looks ahead when the page gets calm just after the pointer moved', async () => {
    const { seen, change } = setup()
    await pass(1)
    point(900, 122)
    change({}, { motion: 'calm' })
    await pass(1)
    expect(seen()).toBe(pose(CAT, 'sit'))
    change({}, { motion: 'lively' })
    await pass(1)
    point(900, 122)
    await pass(0.15)
    change({}, { motion: 'calm' })
    await pass(1)
    expect(seen()).toBe(pose(CAT, 'sit'))
  })

  it('is never larger than its button, and stands in the middle of it', async () => {
    vi.stubGlobal('devicePixelRatio', 1.25)
    const { container } = setup()
    await pass(0.1)
    const { width, left: from } = container.querySelector('canvas')?.style ?? {}
    expect(width).toBe('60px')
    // Nine whole pixels of the screen.
    expect(from).toBe('7.2px')
  })

  it('says its mood once, and not again after every stroke', async () => {
    setup({ mood: 'busy' })
    const heard: string[] = []
    const watch = new MutationObserver((changes) => {
      for (const { target } of changes) {
        const region = target.parentElement?.closest('[role=status]') ?? target
        heard.push(region.textContent ?? '')
      }
    })
    watch.observe(document.body, { subtree: true, childList: true, characterData: true })
    fireEvent.click(screen.getByRole('button'))
    await pass(4)
    watch.disconnect()
    expect(heard).toContain('The cat likes that')
    expect(heard).not.toContain('The cat is busy')
  })

  it.each([
    ['a walk', { walks: true }, () => point(600, 122), 1.2],
    ['a jump', { walks: true }, () => point(140, 40), 1.4],
    ['a yawn', { mood: 'asleep' }, () => {}, 1],
  ] as const)(
    'takes another kind, size and picture in the middle of %s',
    async (_, props, begin, wait) => {
      const { seen, container, change } = setup()
      await pass(1)
      change(props)
      begin()
      await pass(wait)
      expect(seen()).not.toBe(pose(CAT, 'sit'))
      const errors = vi.fn()
      vi.stubGlobal('reportError', errors)
      const canvas = () => container.querySelector('canvas')
      change({ ...props, size: 5 })
      await pass(0.05)
      expect(canvas()?.style.width).toBe('125px')
      change({ ...props, kind: 'frog', size: 4 })
      await pass(0.3)
      expect(canvas()?.style.width).toBe('100px')
      expect(canvas()?.style.height).toBe(`${(FROG.rows + ABOVE) * 4}px`)
      change({ ...props, picture: '.##.\n#@@#\n####' })
      await pass(0.3)
      expect(canvas()?.style.width).toBe('12px')
      // Four dots in each row at most, and none of the animals before is left.
      const dots = read(canvas(), 4).slice(ABOVE * 4)
      expect(dots).toHaveLength(12)
      expect(errors).not.toHaveBeenCalled()
      change({ kind: 'cat', mood: undefined, walks: false, picture: undefined })
      await pass(1)
      expect(canvas()?.style.transform).toBe('')
      expect(canvas()?.style.width).toBe('75px')
    },
  )

  it('leaves nothing running when it is gone', async () => {
    const { unmount } = setup({ walks: true, mood: 'busy' })
    await pass(1)
    unmount()
    await pass(0.1)
    expect(vi.getTimerCount()).toBe(0)
  })
})
