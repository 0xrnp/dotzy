import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { Spacetime } from '.'
import { SpaceSheet } from './sheet'

afterEach(stop)
keepsToScenes(<Spacetime />)

const sheet = (planets: number, onMeet = () => {}) => {
  const made = new SpaceSheet()
  made.show({ planets, speed: 1, color: undefined, onMeet })
  made.fit(800, 500)
  return made
}

describe('planets', () => {
  it('stay in orbit when nothing is in their way', () => {
    const met = vi.fn()
    const one = sheet(1, met)
    for (let i = 0; i < 60 * 30; i++) one.step(1 / 60, 'lively')
    expect(met).not.toHaveBeenCalled()
  })

  it('fall into the sun when they are dropped on it, and tell the page', () => {
    const met = vi.fn()
    const none = sheet(0, met)
    none.press({ x: 400, y: 250 })
    for (let i = 0; i < 60; i++) none.step(1 / 60, 'lively')
    expect(met).toHaveBeenCalledTimes(1)
  })

  it('are not dropped beside the sheet', () => {
    const met = vi.fn()
    const none = sheet(0, met)
    none.press({ x: 2, y: 2 })
    const dots = vi.fn()
    none.draw({ dot: dots })
    const before = dots.mock.calls.length
    dots.mockClear()
    none.press({ x: 520, y: 300 })
    none.draw({ dot: dots })
    expect(dots.mock.calls.length).toBeGreaterThan(before)
  })
})

describe('the keyboard', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sizeOf(240, 150)
  })

  it('drops one, also where nothing moves', async () => {
    const see = watchCanvas()
    render(
      <Dotzy motion="off">
        <Spacetime planets={0} />
      </Dotzy>,
    )
    const before = see()
    fireEvent.keyDown(screen.getByRole('group', { name: /drop a planet/ }), { key: 'Enter' })
    await pass(0.1)
    expect(see()).not.toBe(before)
    expect(vi.getTimerCount()).toBe(0)
  })
})
