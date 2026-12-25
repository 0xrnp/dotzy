import { afterEach, describe, expect, it, vi } from 'vitest'
import { Fence } from './fence'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('Fence', () => {
  it.each([1, 1.4, 0.5])('puts its frame up in the pixels of the box, at scale %d', (scale) => {
    const margins: (string | undefined)[] = []
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(_tell: () => void, { rootMargin }: IntersectionObserverInit) {
          margins.push(rootMargin)
        }
        observe() {}
        disconnect() {}
      },
    )
    const box = document.body.appendChild(document.createElement('div'))
    box.style.overflow = 'visible'
    const element = box.appendChild(document.createElement('b'))
    vi.spyOn(box, 'offsetWidth', 'get').mockReturnValue(500)
    const rect = (left: number, top: number, width: number, height: number) =>
      new DOMRect(50 + left * scale, 20 + top * scale, width * scale, height * scale)
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(rect(0, 0, 500, 300))
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect(200, 100, 90, 40))
    new Fence(box, element, () => {}).set()
    // Top, right, bottom and left.
    box.remove()
    expect(margins).toEqual(['-100px -210px -160px -200px'])
  })
})
