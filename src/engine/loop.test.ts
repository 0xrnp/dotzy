import { afterEach, expect, it, vi } from 'vitest'
import { forget, wake } from './loop'

afterEach(() => vi.unstubAllGlobals())

it('keeps everything else moving when one thing fails', () => {
  const frames: FrameRequestCallback[] = []
  const report = vi.fn()
  vi.stubGlobal('requestAnimationFrame', (next: FrameRequestCallback) => frames.push(next))
  vi.stubGlobal('reportError', report)
  const next = () => frames.shift()?.(0)
  const broken = {
    step: vi.fn(() => {
      throw new Error('no colour')
    }),
  }
  const sound = { step: vi.fn(() => true) }
  wake(broken)
  wake(sound)
  next()
  next()
  expect(sound.step).toHaveBeenCalledTimes(2)
  // It is told once, and not again in every frame.
  expect(broken.step).toHaveBeenCalledOnce()
  expect(report).toHaveBeenCalledOnce()
  forget(sound)
  next()
})
