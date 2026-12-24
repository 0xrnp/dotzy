import { act, fireEvent, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Frame, Player, useFrame, usePlayer } from '.'
import { divisorFrames } from './player.demo'

const frames: Frame[] = [
  { caption: 'First, look at `lo`.' },
  { caption: 'Then go on.' },
  { caption: 'Done.' },
]
function Picture() {
  const { frame, played } = useFrame(frames)
  return <p data-testid="picture">{`${frame?.caption} ${played}`}</p>
}
const said = () => screen.getByRole('status').textContent
const button = (name: string) => screen.getByRole('button', { name })
const bar = () => screen.getByRole('slider', { name: 'Step' })

function Controlled({ loop = false }: { loop?: boolean }) {
  const player = usePlayer({ length: 3, stepTime: 1000, loop })
  return (
    <>
      <output>{`${player.step} ${player.playing}`}</output>
      <Player frames={frames} player={player} />
    </>
  )
}

describe('Player', () => {
  it('starts at the first step, does not play by itself, and drives what is inside', () => {
    render(
      <Player frames={frames}>
        <Picture />
      </Player>,
    )
    expect(said()).toBe('First, look at lo.')
    expect(screen.getByRole('status').querySelector('code')?.textContent).toBe('lo')
    expect(bar().getAttribute('aria-valuetext')).toBe('1 of 3')
    button('Play')

    fireEvent.click(button('Step forward'))
    expect(said()).toBe('Then go on.')
    expect(screen.getByTestId('picture').textContent).toBe('Then go on. true')
    fireEvent.click(button('Step back'))
    expect(said()).toBe('First, look at lo.')
    expect(button('Step back').getAttribute('aria-disabled')).toBe('true')
  })

  it('gives the step to a function', () => {
    render(<Player frames={frames}>{(step) => <p>step {step}</p>}</Player>)
    fireEvent.click(button('Step forward'))
    screen.getByText('step 1')
  })

  it('steps with the arrow keys, wherever the focus is in its controls', async () => {
    render(<Player frames={frames} />)
    button('Play').focus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
    expect(said()).toBe('Done.')
    await userEvent.keyboard('{ArrowLeft}')
    expect(said()).toBe('Then go on.')
    bar().focus()
    await userEvent.keyboard('{Home}')
    expect(said()).toBe('First, look at lo.')
    await userEvent.keyboard('{ArrowRight}')
    expect(said()).toBe('Then go on.')
  })

  it('leaves keys alone that are pressed inside a picture', async () => {
    render(
      <Player frames={frames}>
        <input aria-label="mine" />
      </Player>,
    )
    await userEvent.type(screen.getByLabelText('mine'), 'a b{ArrowLeft}{ArrowRight}')
    expect(said()).toBe('First, look at lo.')
    expect((screen.getByLabelText('mine') as HTMLInputElement).value).toBe('a b')
  })

  it('cannot play one step, and survives none', () => {
    const { rerender } = render(<Player frames={frames.slice(0, 1)} />)
    expect(button('Play').getAttribute('aria-disabled')).toBe('true')
    rerender(<Player frames={[]} />)
    expect(said()).toBe('')
  })

  it('uses the words it is given', () => {
    render(
      <Player
        frames={frames}
        labels={{ play: 'Abspielen', position: (step, length) => `${step} von ${length}` }}
      />,
    )
    button('Abspielen')
    screen.getByText('1 von 3')
  })
})

describe('usePlayer', () => {
  it('moves one step for every call, also for two calls at once', () => {
    const { result } = renderHook(() => usePlayer({ length: 5 }))
    const twice = (move: () => void) =>
      act(() => {
        move()
        move()
      })
    twice(result.current.next)
    expect(result.current.step).toBe(2)
    twice(result.current.next)
    twice(result.current.next)
    expect(result.current.step).toBe(4)
    act(result.current.back)
    expect(result.current.step).toBe(3)
  })
})

describe('playing', () => {
  let seen: ((entries: { isIntersecting: boolean }[]) => void)[] = []
  const Real = globalThis.IntersectionObserver
  beforeEach(() => {
    vi.useFakeTimers()
    seen = []
    class Observer {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        seen.push(callback)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return []
      }
    }
    Object.assign(globalThis, { IntersectionObserver: Observer })
  })
  afterEach(() => {
    vi.useRealTimers()
    Object.assign(globalThis, { IntersectionObserver: Real })
  })
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  const state = () => document.querySelector('output')?.textContent

  it('goes on at once, then step by step, and stops at the end', () => {
    render(<Controlled />)
    fireEvent.click(button('Play'))
    expect(state()).toBe('1 true')
    wait(999)
    expect(state()).toBe('1 true')
    wait(1)
    expect(state()).toBe('2 false')
    fireEvent.click(button('Play'))
    expect(state()).toBe('0 true')
  })

  it('is faster at a higher speed', () => {
    render(<Controlled />)
    fireEvent.click(button('Speed 1×'))
    fireEvent.click(button('Speed 1.5×'))
    button('Speed 2×')
    fireEvent.click(button('Play'))
    wait(500)
    expect(state()).toBe('2 false')
  })

  it('starts over when it loops', () => {
    render(<Controlled loop />)
    fireEvent.click(button('Play'))
    wait(1000)
    wait(1000)
    expect(state()).toBe('0 true')
  })

  it('stops when someone steps, and when it is off screen', () => {
    render(<Controlled />)
    fireEvent.click(button('Play'))
    fireEvent.click(button('Step back'))
    expect(state()).toBe('0 false')

    fireEvent.click(button('Play'))
    expect(state()).toBe('1 true')
    act(() => {
      for (const call of seen) call([{ isIntersecting: false }])
    })
    expect(state()).toBe('1 false')
    wait(5000)
    expect(state()).toBe('1 false')
  })

  it('plays and pauses with space while the bar has the focus', () => {
    render(<Controlled />)
    fireEvent.keyDown(bar(), { key: ' ' })
    expect(state()).toBe('1 true')
    fireEvent.keyDown(bar(), { key: ' ' })
    expect(state()).toBe('1 false')
  })
})

describe('divisorFrames', () => {
  it('finds the greatest common divisor', () => {
    const slow = (a: number, b: number) => {
      for (let n = Math.min(a, b); ; n--) if (a % n === 0 && b % n === 0) return n
    }
    for (const [a, b] of [
      [48, 18],
      [17, 5],
      [12, 12],
      [6, 48],
    ] as const) {
      expect(divisorFrames(a, b).at(-1)?.a).toBe(slow(a, b))
    }
  })
})
