import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// jsdom has no canvas, layout observers or media queries. Components must work without them drawing.
HTMLCanvasElement.prototype.getContext = () => null
class Observer {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() {
    return []
  }
}
Object.assign(globalThis, { ResizeObserver: Observer, IntersectionObserver: Observer })
window.matchMedia = (media) =>
  Object.assign(new EventTarget(), {
    media,
    matches: false,
    onchange: null,
    addListener() {},
    removeListener() {},
  })

afterEach(cleanup)
