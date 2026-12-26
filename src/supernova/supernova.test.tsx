import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { Supernova } from '.'

afterEach(stop)
keepsToScenes(<Supernova />)

const view = () => screen.getByRole('group', { name: /blow it up/ })
const state = () => screen.getByRole('status').textContent

describe('a star', () => {
  let see: ReturnType<typeof watchCanvas>
  beforeEach(() => {
    vi.useFakeTimers()
    sizeOf(240, 150)
    see = watchCanvas()
  })

  it('blows up when it is pressed, and comes back, also where nothing moves', async () => {
    const change = vi.fn()
    render(
      <Dotzy motion="off">
        <Supernova onExplodedChange={change} />
      </Dotzy>,
    )
    const burning = see()
    fireEvent.keyDown(view(), { key: 'Enter' })
    expect(state()).toBe('The star has blown up and left a pulsar.')
    await pass(0.1)
    expect(see()).not.toBe(burning)
    fireEvent.click(view(), { detail: 1 })
    expect(state()).toBe('The star burns.')
    await pass(0.1)
    expect(see()).toBe(burning)
    expect(change.mock.calls).toEqual([[true], [false]])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does what the page says when the page decides', () => {
    const change = vi.fn()
    const { rerender } = render(<Supernova exploded={false} onExplodedChange={change} />)
    act(() => {
      fireEvent.keyDown(view(), { key: ' ' })
    })
    expect(change).toHaveBeenCalledWith(true)
    expect(state()).toBe('The star burns.')
    rerender(<Supernova exploded onExplodedChange={change} />)
    expect(state()).toBe('The star has blown up and left a pulsar.')
  })
})
