import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotwork } from '../look/provider'
import { descriptionOf } from '../test/description'
import { Rating, type RatingProps } from '.'

const View = (props: Partial<RatingProps>) => (
  <Dotwork locale="en-GB">
    <Rating {...props} label="Book" />
  </Dotwork>
)
const group = () => screen.getByRole('radiogroup', { name: 'Book' })
const star = (n: number) => screen.getByRole('radio', { name: `${n} of 5` })
const checked = () =>
  screen.queryAllByRole('radio', { checked: true }).map((one) => one.getAttribute('aria-label'))
const lit = () =>
  [...document.querySelectorAll('.dw-rating-star')].map((one) =>
    Number(one.getAttribute('data-lit')),
  )

describe('Rating', () => {
  it('is a group of radio buttons that lights up to the chosen one', async () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    expect(group()).toBeTruthy()
    expect(lit()).toEqual([0, 0, 0, 0, 0])
    await userEvent.click(star(3))
    expect(change.mock.calls).toEqual([[3]])
    expect(checked()).toEqual(['3 of 5'])
    expect(lit()).toEqual([1, 1, 1, 0, 0])
    await userEvent.keyboard('{ArrowRight}')
    expect(change).toHaveBeenLastCalledWith(4)
    expect(document.activeElement).toBe(star(4))
  })

  it('shows what a star would do while the mouse is over it, and not after a touch', () => {
    render(<View defaultValue={2} />)
    fireEvent.pointerEnter(star(4), { pointerType: 'touch' })
    expect(lit()).toEqual([1, 1, 0, 0, 0])
    fireEvent.pointerEnter(star(4), { pointerType: 'mouse' })
    expect(lit()).toEqual([1, 1, 1, 1, 0])
    expect(checked()).toEqual(['2 of 5'])
    fireEvent.pointerLeave(group())
    expect(lit()).toEqual([1, 1, 0, 0, 0])
  })

  it('shows a value to the nearest half, in words as well', () => {
    const shown = (props: Partial<RatingProps>) => {
      const { container, unmount } = render(<View {...props} readOnly />)
      const found = [container.textContent, lit()]
      unmount()
      return found
    }
    expect(shown({ value: 3.6 })).toEqual(['Book: 3.6 of 5', [1, 1, 1, 0.5, 0]])
    expect(shown({ value: 3.8 })).toEqual(['Book: 3.8 of 5', [1, 1, 1, 1, 0]])
    expect(shown({ value: 2, names: ['bad', 'fair'], max: 2 })).toEqual(['Book: fair', [1, 1]])
    expect(shown({ value: 9 })).toEqual(['Book: 5 of 5', [1, 1, 1, 1, 1]])
    expect(shown({ value: Number.NaN })).toEqual(['Book: ', [0, 0, 0, 0, 0]])
    expect(shown({ value: null })).toEqual(['Book: ', [0, 0, 0, 0, 0]])
  })

  it('names its stars', () => {
    render(<View names={['bad', 'fair', 'good']} max={3} defaultValue={2} />)
    expect(checked()).toEqual(['fair'])
    screen.getByText('fair')
  })

  it('is taken back only when it may be', async () => {
    const change = vi.fn()
    const { rerender } = render(<View defaultValue={3} onValueChange={change} />)
    await userEvent.click(star(3))
    await userEvent.keyboard('{Delete}')
    expect(change).not.toHaveBeenCalled()
    rerender(<View defaultValue={3} onValueChange={change} clearable />)
    await userEvent.click(star(3))
    expect(change.mock.calls).toEqual([[null]])
    expect(checked()).toEqual([])
    await userEvent.click(star(2))
    await userEvent.keyboard('{Backspace}')
    expect(change).toHaveBeenLastCalledWith(null)
    expect(lit()).toEqual([0, 0, 0, 0, 0])
  })

  it('stays where the page keeps it', async () => {
    const change = vi.fn()
    const { rerender } = render(<View value={2} onValueChange={change} />)
    await userEvent.click(star(5))
    expect(change).toHaveBeenCalledWith(5)
    expect(checked()).toEqual(['2 of 5'])
    rerender(<View value={null} onValueChange={change} />)
    expect(checked()).toEqual([])
  })

  it('submits, tells a form of each change once, and goes back on reset', async () => {
    const heard: unknown[] = []
    const { container } = render(
      <form onInput={(event) => heard.push(new FormData(event.currentTarget).get('stars'))}>
        <View name="stars" defaultValue={2} clearable />
      </form>,
    )
    await userEvent.click(star(4))
    expect(heard).toEqual(['4'])
    await userEvent.click(star(4))
    expect(heard).toEqual(['4', null])
    act(() => container.querySelector('form')?.reset())
    expect(checked()).toEqual(['2 of 5'])
    expect(heard).toHaveLength(2)
  })

  it('is listed by a form while nothing is chosen', async () => {
    const send = vi.fn()
    render(
      <Form onSubmit={send}>
        <View name="stars" required />
      </Form>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(send).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('link', { name: /^Book: / }))
    expect(group().contains(document.activeElement)).toBe(true)
  })

  it('goes the way the page reads', async () => {
    const change = vi.fn()
    render(
      <div style={{ direction: 'rtl' }}>
        <View defaultValue={3} onValueChange={change} />
      </div>,
    )
    act(() => star(3).focus())
    await userEvent.keyboard('{ArrowLeft}')
    expect(change).toHaveBeenLastCalledWith(4)
  })

  it('says what is wrong, keeps the handlers of the page, and is still while disabled', async () => {
    const press = vi.fn()
    const change = vi.fn()
    const props = { error: 'Choose one.', onKeyDown: press, onValueChange: change }
    const { rerender } = render(<View {...props} defaultValue={1} />)
    expect(descriptionOf(group())).toBe('Choose one.')
    act(() => star(1).focus())
    fireEvent.keyDown(star(1), { key: 'a' })
    expect(press).toHaveBeenCalledTimes(1)
    rerender(<View {...props} disabled />)
    expect(screen.queryByText('Choose one.')).toBeNull()
    await userEvent.click(star(4))
    expect(change).not.toHaveBeenCalled()
  })

  it('goes back with a form elsewhere on the page, unless the page prevents it', async () => {
    let stays = true
    render(
      <>
        <form id="there" onReset={(event) => stays && event.preventDefault()} />
        <View form="there" name="stars" defaultValue={2} />
      </>,
    )
    const form = document.querySelector('form') as HTMLFormElement
    await userEvent.click(star(4))
    act(() => form.reset())
    expect(checked()).toEqual(['4 of 5'])
    stays = false
    act(() => form.reset())
    expect(checked()).toEqual(['2 of 5'])
  })

  it('only shows, and still sends its value and keeps what the page gives it', () => {
    const own = createRef<HTMLDivElement>()
    const all = { name: 'stars', value: 3.6, readOnly: true, ref: own, title: 'Of 12 readers' }
    const { container, rerender } = render(
      <form>
        <View {...all} />
      </form>,
    )
    const sent = () => [...new FormData(container.querySelector('form') ?? undefined)]
    expect(sent()).toEqual([['stars', '3.6']])
    expect(own.current).toBe(screen.getByTitle('Of 12 readers'))
    // It stands in a line of text.
    expect(own.current?.tagName).toBe('SPAN')
    rerender(
      <form>
        <View {...all} value={null} description="By readers." error="Too few." />
      </form>,
    )
    expect(sent()).toEqual([])
    screen.getByText('Too few.')
    rerender(
      <form>
        <View {...all} disabled />
      </form>,
    )
    expect(sent()).toEqual([])
  })
})
it('gives every star an id of its own on a server', () => {
  const html = renderToString(<Rating label="book" name="book" defaultValue={3} />)
  const ids = [...html.matchAll(/ id="([^"]*)"/g)].map(([, id]) => id)
  expect(ids.length).toBeGreaterThan(5)
  expect(new Set(ids).size).toBe(ids.length)
})
