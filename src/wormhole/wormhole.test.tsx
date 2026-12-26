import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { Wormhole } from '.'
import { Throat } from './throat'

afterEach(stop)
keepsToScenes(<Wormhole />)

const view = () => screen.getByRole('group', { name: /send light/ })

describe('light that is sent', () => {
  it('comes out on the other side after a few seconds', () => {
    const arrive = vi.fn()
    const throat = new Throat()
    throat.show({ speed: 1, colors: undefined, onArrive: arrive })
    throat.press({ x: 10, y: 10 })
    for (let i = 0; i < 60; i++) throat.step(1 / 60, 'lively')
    expect(arrive).not.toHaveBeenCalled()
    for (let i = 0; i < 60 * 6; i++) throat.step(1 / 60, 'lively')
    expect(arrive).toHaveBeenCalledTimes(1)
  })

  describe('in a page', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      sizeOf(240, 150)
      watchCanvas()
    })

    it('arrives at once where nothing may move', async () => {
      const arrive = vi.fn()
      render(
        <Dotzy motion="off">
          <Wormhole onArrive={arrive} />
        </Dotzy>,
      )
      fireEvent.keyDown(view(), { key: 'Enter' })
      await pass(0.1)
      expect(arrive).toHaveBeenCalledTimes(1)
    })

    it('has no button to stop it when it stands', () => {
      render(<Wormhole speed={0} />)
      expect(screen.queryByRole('button')).toBeNull()
    })
  })
})
