import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { DotWave } from '.'
import { Sea, type SeaLook } from './sea'

afterEach(stop)
keepsToScenes(<DotWave />)

const look: SeaLook = { waves: 1, speed: 1, moon: false, boat: false, light: 'accent' }
type Dot = { x: number; y: number; tone: number }
function made(wanted: Partial<SeaLook> = {}) {
  const sea = new Sea()
  sea.show({ ...look, ...wanted })
  sea.fit(800, 500)
  const dots = () => {
    const found: Dot[] = []
    sea.draw({ dot: (x, y, _radius, _strength, tone) => found.push({ x, y, tone }) })
    return found
  }
  const pass = (seconds: number) => {
    for (let i = 0; i < seconds * 30; i++) sea.step(1 / 30, 'lively')
  }
  return { sea, dots, pass }
}
/** The sail and the moon are the only ones in this colour. */
const middleOf = (dots: Dot[]) => {
  const all = dots.filter(({ tone }) => tone === 1)
  return all.reduce((sum, { x }) => sum + x, 0) / all.length
}

describe('the sea', () => {
  it('hides what is behind a wave, and hides more the higher they are', () => {
    const flat = made({ waves: 0 }).dots().length
    const usual = made().dots().length
    const storm = made({ waves: 2 }).dots().length
    expect(usual).toBeLessThan(flat)
    expect(storm).toBeLessThan(usual)
  })

  it('moves, and stays below the horizon', () => {
    const { dots, pass } = made({ waves: 0.5 })
    const before = dots()
    pass(1)
    const after = dots()
    expect(after).not.toEqual(before)
    // Stars are above, and the water begins at 44 percent.
    expect(after.filter(({ y }) => y > 215 && y < 500).length).toBeGreaterThan(1500)
  })

  it('has a boat that sails to where the water is pressed', () => {
    const { sea, dots, pass } = made({ boat: true })
    sea.press({ x: 640, y: 380 })
    pass(16)
    expect(Math.abs(middleOf(dots()) - 640)).toBeLessThan(110)
    sea.press({ x: 160, y: 380 })
    pass(16)
    expect(Math.abs(middleOf(dots()) - 160)).toBeLessThan(110)
  })

  it('lets a press on the sky be', () => {
    const { sea } = made()
    sea.press({ x: 100, y: 30 })
    expect(sea.step(0.1, 'calm')).toBe(false)
    sea.press({ x: 100, y: 400 })
    expect(sea.step(0.1, 'calm')).toBe(true)
    for (let i = 0; i < 50; i++) sea.step(0.1, 'calm')
    expect(sea.step(0.1, 'calm')).toBe(false)
  })
})

describe('DotWave', () => {
  it('keeps the words in front, and a press on a button away from the water', async () => {
    vi.useFakeTimers()
    sizeOf(400, 300)
    watchCanvas()
    const press = vi.spyOn(Sea.prototype, 'press')
    const told = vi.fn()
    render(
      <Dotzy>
        <DotWave data-testid="sea" onClick={told}>
          <button type="button">Book</button>
        </DotWave>
      </Dotzy>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Book' }), { detail: 1 })
    expect(press).not.toHaveBeenCalled()
    // A finger that goes down to scroll is no press.
    fireEvent.pointerDown(screen.getByTestId('sea'))
    expect(press).not.toHaveBeenCalled()
    fireEvent.click(screen.getByTestId('sea'), { detail: 1 })
    expect(press).toHaveBeenCalledTimes(1)
    expect(told).toHaveBeenCalledTimes(2)
    await pass(0.1)
  })

  it('takes odd values, and boxes of every size', async () => {
    vi.useFakeTimers()
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    watchCanvas()
    for (const [width, height] of [
      [1, 1],
      [3000, 30],
      [20, 1800],
    ] as const) {
      sizeOf(width, height)
      const { unmount } = render(<DotWave waves={Number.NaN} speed={Number.POSITIVE_INFINITY} />)
      await pass(0.3)
      unmount()
    }
    await pass(0.1)
    expect(wrong).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
