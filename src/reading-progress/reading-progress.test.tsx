import { act, render, screen, waitFor } from '@testing-library/react'
import { Profiler, useRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReadingProgress } from '.'

afterEach(() => vi.restoreAllMocks())

/** The test browser lays nothing out, so each element is told its size, by its id. */
function lay(sizes: Record<string, { scroll: number; client: number }>) {
  const of = (element: Element) => sizes[element.id || element.localName]
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return of(this)?.scroll ?? 0
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return of(this)?.client ?? 0
  })
}
/** Tops and heights, which a test may change as if the page had scrolled. */
function place(boxes: Record<string, { top: number; height: number }>) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const { top, height } = boxes[this.id] ?? { top: 0, height: 0 }
    return new DOMRect(0, top, 100, height)
  })
}
const scroll = (from: EventTarget = document) =>
  act(() => {
    from.dispatchEvent(new Event('scroll'))
  })
const bar = () => screen.getByRole('progressbar', { name: 'Reading progress' })
const read = () => bar().getAttribute('aria-valuenow')

function Reader({ scrolls }: { scrolls?: 'text' | 'around' }) {
  const text = useRef<HTMLDivElement>(null)
  return (
    <>
      <ReadingProgress target={text} />
      <div
        id="around"
        data-testid="around"
        style={scrolls === 'around' ? { overflowY: 'auto' } : {}}
      >
        <div
          id="text"
          data-testid="text"
          ref={text}
          style={scrolls === 'text' ? { overflowY: 'auto' } : {}}
        />
      </div>
    </>
  )
}

describe('ReadingProgress', () => {
  it('follows the page without a render for each step, and says where it came to rest', async () => {
    lay({ html: { scroll: 2000 + innerHeight, client: innerHeight } })
    const page = document.documentElement
    page.scrollTop = 0
    const onRender = vi.fn()
    render(
      <Profiler id="reading" onRender={onRender}>
        <ReadingProgress />
      </Profiler>,
    )
    expect(read()).toBe('0')
    onRender.mockClear()
    for (let y = 50; y <= 1000; y += 50) {
      page.scrollTop = y
      scroll()
    }
    expect(onRender).not.toHaveBeenCalled()
    await waitFor(() => expect(read()).toBe('50'))
    expect(onRender).toHaveBeenCalledTimes(1)

    page.scrollTop = 1999.4
    scroll()
    await waitFor(() => expect(read()).toBe('100'))
    page.scrollTop = 0
  })

  it('reads an article from its top at the top of the window to its end at the bottom', async () => {
    const boxes = { text: { top: 400, height: innerHeight + 1000 } }
    lay({})
    place(boxes)
    render(<Reader />)
    expect(read()).toBe('0')
    boxes.text.top = -250
    scroll()
    await waitFor(() => expect(read()).toBe('25'))
    boxes.text.top = -1000
    scroll()
    await waitFor(() => expect(read()).toBe('100'))
  })

  it('has read a short article when its end is in view, and not before', async () => {
    const boxes = { text: { top: innerHeight + 200, height: 100 } }
    lay({})
    place(boxes)
    render(<Reader />)
    expect(read()).toBe('0')
    boxes.text.top = innerHeight - 100
    scroll()
    await waitFor(() => expect(read()).toBe('100'))
  })

  it('follows a box that scrolls by itself', async () => {
    lay({ text: { scroll: 900, client: 100 } })
    render(<Reader scrolls="text" />)
    expect(read()).toBe('0')
    const text = screen.getByTestId('text')
    text.scrollTop = 200
    scroll(text)
    await waitFor(() => expect(read()).toBe('25'))
  })

  it('measures an article against the box that it scrolls in', async () => {
    const boxes = { around: { top: 50, height: 200 }, text: { top: 50, height: 1000 } }
    lay({ around: { scroll: 1000, client: 200 } })
    place(boxes)
    render(<Reader scrolls="around" />)
    expect(read()).toBe('0')
    boxes.text.top = 50 - 400
    scroll(screen.getByTestId('around'))
    await waitFor(() => expect(read()).toBe('50'))
  })

  it('claims nothing in HTML made on a server', () => {
    const html = renderToStaticMarkup(<ReadingProgress />)
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('aria-valuenow')
  })
})
