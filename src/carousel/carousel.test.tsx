import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Carousel, type CarouselItem } from '.'

const items = ['one', 'two', 'three', 'four'].map(
  (id): CarouselItem => ({ id, content: <input aria-label={id} /> }),
)
const view = () => screen.getByRole('group', { name: 'News' })
const position = () => document.querySelector('.dz-carousel-position')?.textContent
const button = (name: string) => screen.getByRole('button', { name })

describe('Carousel', () => {
  let scrolled: number[]
  // Items are as wide as the view, 100 pixels each. The test browser lays nothing out.
  beforeEach(() => {
    scrolled = []
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const box = document.querySelector('.dz-carousel-view')
      const at = this === box ? 0 : [...(this.parentElement?.children ?? [])].indexOf(this) * 100
      return new DOMRect(this === box ? 0 : at - (box?.scrollLeft ?? 0), 0, 100, 50)
    })
    vi.spyOn(HTMLElement.prototype, 'scrollBy').mockImplementation(function (
      this: HTMLElement,
      options?: ScrollToOptions | number,
    ) {
      const left = typeof options === 'object' ? (options.left ?? 0) : 0
      scrolled.push(left)
      this.scrollLeft += left
      fireEvent.scroll(this)
    })
  })
  afterEach(() => vi.restoreAllMocks())

  it('is a named carousel with a list, and says where it is in words', () => {
    render(<Carousel label="News" items={items} />)
    const region = screen.getByRole('region', { name: 'News' })
    expect(region.getAttribute('aria-roledescription')).toBe('carousel')
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(position()).toBe('1 of 4')
  })

  it('moves with its buttons, which keep the focus at either end', async () => {
    render(<Carousel label="News" items={items.slice(0, 2)} />)
    expect(button('Previous').getAttribute('aria-disabled')).toBe('true')
    await userEvent.click(button('Next'))
    expect(position()).toBe('2 of 2')
    expect(button('Next').getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(button('Next'))
    await userEvent.click(button('Next'))
    expect(scrolled).toEqual([100])
    await userEvent.click(button('Previous'))
    expect(position()).toBe('1 of 2')
  })

  it('moves with the arrow keys, but not from inside an item', async () => {
    render(<Carousel label="News" items={items} />)
    act(() => view().focus())
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    expect(position()).toBe('3 of 4')
    await userEvent.keyboard('{Home}')
    expect(position()).toBe('1 of 4')
    await userEvent.type(screen.getByRole('textbox', { name: 'one' }), '{ArrowRight}{End}')
    expect(position()).toBe('1 of 4')
  })

  it('never moves by itself', () => {
    vi.useFakeTimers()
    render(<Carousel label="News" items={items} />)
    act(() => vi.advanceTimersByTime(120_000))
    expect(scrolled).toEqual([])
    vi.useRealTimers()
  })

  it('says so when it is empty', () => {
    render(<Carousel label="News" items={[]} empty="No news" />)
    expect(screen.getByText('No news')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
