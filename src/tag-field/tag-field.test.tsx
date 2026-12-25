import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, type KeyboardEvent } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Form } from '../form'
import { Dotwork } from '../look/provider'
import { descriptionOf } from '../test/description'
import { TagField, type TagFieldProps } from '.'

const View = (props: Partial<TagFieldProps>) => (
  <Dotwork locale="en-GB">
    <TagField {...props} label="Topics" />
  </Dotwork>
)
const input = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Topics' })
const tags = () => screen.queryAllByRole('listitem').map((one) => one.textContent)
const remover = (tag: string) => screen.getByRole('button', { name: `Remove ${tag}` })
const said = () => screen.getByRole('status').textContent

describe('TagField', () => {
  it('adds with Enter, a comma, and when it is left', async () => {
    const change = vi.fn()
    render(<View onValueChange={change} />)
    await userEvent.type(input(), '  rye   bread {Enter}')
    expect(change).toHaveBeenLastCalledWith(['rye bread'])
    expect(said()).toBe('rye bread added')
    await userEvent.type(input(), 'soup,')
    expect(tags()).toEqual(['rye bread', 'soup'])
    expect(input().value).toBe('')
    await userEvent.type(input(), 'tea')
    await userEvent.tab()
    expect(tags()).toEqual(['rye bread', 'soup', 'tea'])
    expect(change).toHaveBeenCalledTimes(3)
  })

  it('takes a pasted list apart, with what was typed around it', async () => {
    const change = vi.fn()
    render(<View defaultValue={['soup']} onValueChange={change} />)
    await userEvent.type(input(), 'oat cake')
    input().setSelectionRange(3, 3)
    await userEvent.paste('meal\nSoup\r\nrye; dill,, tea\tdill\nhoney')
    expect(change.mock.calls).toEqual([[['soup', 'oatmeal', 'rye', 'dill', 'tea', 'honey cake']]])
    expect(input().value).toBe('')
  })

  it('leaves one pasted text to be typed on', async () => {
    render(<View />)
    await userEvent.type(input(), 'rye ')
    await userEvent.paste('bread')
    expect(input().value).toBe('rye bread')
    expect(tags()).toEqual([])
  })

  it('has nothing twice, also when the page gives it twice', async () => {
    const change = vi.fn()
    render(<View defaultValue={['soup', '', 'Soup', 'tea']} onValueChange={change} />)
    expect(tags()).toEqual(['soup', 'tea'])
    fireEvent.change(input(), { target: { value: 'cafe\u0301,caf\u00e9,' } })
    expect(change.mock.calls).toEqual([[['soup', 'tea', 'caf\u00e9']]])
    change.mockClear()
    await userEvent.type(input(), 'SOUP{Enter}')
    expect(change).not.toHaveBeenCalled()
    expect(input().value).toBe('')
    expect(said()).toBe('soup is there already')
    const known = () => document.querySelectorAll('[data-known]')
    expect([...known()].map((one) => one.textContent)).toEqual(['soup'])
    const [before] = known()
    await userEvent.type(input(), 'soup{Enter}')
    expect(known()[0]).not.toBe(before)
  })

  it('removes the last with Backspace, but not while a text is deleted', async () => {
    render(<View defaultValue={['soup', 'tea']} />)
    await userEvent.type(input(), 'a{Backspace}')
    expect(tags()).toEqual(['soup', 'tea'])
    fireEvent.keyDown(input(), { key: 'Backspace', repeat: true })
    expect(tags()).toEqual(['soup', 'tea'])
    await userEvent.keyboard('{Backspace}')
    expect(tags()).toEqual(['soup'])
    expect(said()).toBe('tea removed')
    expect(document.activeElement).toBe(input())
  })

  it('walks its tags with arrows, and hands the focus on when one goes', async () => {
    render(<View defaultValue={['a', 'b', 'c']} />)
    act(() => input().focus())
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(document.activeElement).toBe(remover('b'))
    await userEvent.keyboard('{Delete}')
    expect(tags()).toEqual(['a', 'c'])
    expect(document.activeElement).toBe(remover('c'))
    await userEvent.keyboard('{Backspace}')
    expect(document.activeElement).toBe(remover('a'))
    await userEvent.click(remover('a'))
    expect(document.activeElement).toBe(input())
    expect(tags()).toEqual([])
  })

  it('leaves arrows with a modifier, and those inside a text, to the browser', async () => {
    render(<View defaultValue={['a']} />)
    act(() => input().focus())
    expect(fireEvent.keyDown(input(), { key: 'ArrowLeft', altKey: true })).toBe(true)
    await userEvent.keyboard('bc{ArrowLeft}')
    expect(document.activeElement).toBe(input())
    // From the start of a text it is a step to the tags, and the text waits.
    await userEvent.keyboard('{Home}{ArrowLeft}')
    expect(document.activeElement).toBe(remover('a'))
    expect(input().value).toBe('bc')
    expect(tags()).toEqual(['a'])
  })

  it('goes the way the page reads', async () => {
    render(
      <div style={{ direction: 'rtl' }}>
        <View defaultValue={['a', 'b']} />
      </div>,
    )
    act(() => input().focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(remover('b'))
  })

  it('keeps what it refuses, with the reason, and adds the rest', async () => {
    const check = (tag: string) => (tag.includes('@') ? undefined : `${tag} is no address.`)
    render(<View check={check} />)
    act(() => input().focus())
    await userEvent.paste('ana@post.example, bo, cy')
    expect(tags()).toEqual(['ana@post.example'])
    expect(input().value).toBe('bo, cy')
    expect(descriptionOf(input())).toBe('bo is no address.')
    expect(input().getAttribute('aria-invalid')).toBe('true')
    await userEvent.clear(input())
    expect(input().getAttribute('aria-invalid')).toBeNull()
  })

  it('takes no more than it may', async () => {
    render(<View max={2} defaultValue={['a']} />)
    await userEvent.type(input(), 'b{Enter}c{Enter}')
    expect(tags()).toEqual(['a', 'b'])
    expect(input().value).toBe('c')
    expect(descriptionOf(input())).toBe('2 at most. Remove one first.')
  })

  it('does not take the Enter that ends a word of an input method', () => {
    render(<View />)
    fireEvent.change(input(), { target: { value: 'スープ' } })
    fireEvent.keyDown(input(), { key: 'Enter', isComposing: true })
    // Safari.
    fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 })
    expect(tags()).toEqual([])
    fireEvent.keyDown(input(), { key: 'Enter' })
    expect(tags()).toEqual(['スープ'])
  })

  it('stays where the page keeps it', async () => {
    const change = vi.fn()
    const { rerender } = render(<View value={['a']} onValueChange={change} />)
    await userEvent.type(input(), 'b{Enter}')
    expect(change).toHaveBeenCalledWith(['a', 'b'])
    expect(tags()).toEqual(['a'])
    rerender(<View value={[]} onValueChange={change} />)
    expect(tags()).toEqual([])
  })

  it('submits each tag, tells a form of a change once, and goes back on reset', async () => {
    const heard: unknown[] = []
    const { container } = render(
      <form
        onInput={(event) => {
          // What is typed fires as well. Only the tags matter here.
          if (event.target !== input()) heard.push(new FormData(event.currentTarget).getAll('t'))
        }}
      >
        <View name="t" defaultValue={['a']} />
      </form>,
    )
    await userEvent.type(input(), 'b{Enter}')
    expect(heard).toEqual([['a', 'b']])
    await userEvent.type(input(), 'half')
    const form = container.querySelector('form')
    act(() => form?.reset())
    expect(tags()).toEqual(['a'])
    expect(input().value).toBe('')
    expect(new FormData(form ?? undefined).getAll('t')).toEqual(['a'])
  })

  it('is listed by a form while it is empty, and the link leads to it', async () => {
    const send = vi.fn((_: FormData) => undefined)
    render(
      <Form onSubmit={send}>
        <View name="t" required />
      </Form>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(send).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('link', { name: /^Topics: / }))
    expect(document.activeElement).toBe(input())
    // Left for the button, which is part of sending: what is typed goes along.
    await userEvent.type(input(), 'soup')
    await userEvent.click(screen.getByRole('button', { name: /^Not sent/ }))
    expect(send.mock.lastCall?.[0].getAll('t')).toEqual(['soup'])
  })

  it('does not let a form go without a text that was refused', async () => {
    const send = vi.fn((_: FormData) => undefined)
    render(
      <Form onSubmit={send}>
        <View name="t" defaultValue={['a']} check={() => 'No.'} />
      </Form>,
    )
    await userEvent.type(input(), 'b')
    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(send).not.toHaveBeenCalled()
    screen.getByRole('link', { name: 'Topics: No.' })
    expect(input().form?.checkValidity()).toBe(false)
    await userEvent.clear(input())
    expect(input().form?.checkValidity()).toBe(true)
  })

  it('shows what is wrong with a form', () => {
    render(
      <Form onSubmit={() => undefined} errors={{ t: 'Too odd.' }}>
        {(errors) => <View name="t" error={errors.t} />}
      </Form>,
    )
    expect(descriptionOf(input())).toBe('Too odd.')
    screen.getByRole('link', { name: 'Topics: Too odd.' })
  })

  it('leaves the ref and the handlers of the page alone, and obeys them', async () => {
    const ref = createRef<HTMLInputElement>()
    const on = { onFocus: vi.fn(), onBlur: vi.fn(), onPaste: vi.fn() }
    const press = (event: KeyboardEvent) => {
      if (event.key === 'Enter') event.preventDefault()
    }
    render(<View ref={ref} {...on} onKeyDown={press} />)
    expect(ref.current).toBe(input())
    await userEvent.type(input(), 'b{Enter}')
    expect(tags()).toEqual([])
    await userEvent.paste('c')
    await userEvent.tab()
    expect(Object.values(on).map(({ mock }) => mock.calls.length)).toEqual([1, 1, 1])
  })

  it('cannot be changed while it is disabled or read only', () => {
    const { rerender } = render(<View defaultValue={['a']} readOnly />)
    expect(screen.queryByRole('button')).toBeNull()
    fireEvent.keyDown(input(), { key: 'Backspace' })
    const paste = createEvent.paste(input(), { clipboardData: { getData: () => 'b,c' } })
    fireEvent(input(), paste)
    expect(tags()).toEqual(['a'])
    rerender(<View defaultValue={['a']} disabled error="No." />)
    expect(input().disabled).toBe(true)
    expect(screen.queryByText('No.')).toBeNull()
  })

  it('goes back with a form elsewhere on the page, unless the page prevents it', async () => {
    let stays = true
    render(
      <>
        <form id="there" onReset={(event) => stays && event.preventDefault()} />
        <View form="there" name="t" defaultValue={['a']} />
      </>,
    )
    const form = document.querySelector('form') as HTMLFormElement
    await userEvent.type(input(), 'b{Enter}')
    act(() => form.reset())
    expect(tags()).toEqual(['a', 'b'])
    stays = false
    act(() => form.reset())
    expect(tags()).toEqual(['a'])
  })

  it('keeps tags apart that differ in a number at the end', async () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<View defaultValue={['step', 'step 1']} />)
    await userEvent.type(input(), 'step{Enter}')
    expect(complain).not.toHaveBeenCalled()
    complain.mockRestore()
    await userEvent.click(remover('step 1'))
    expect(tags()).toEqual(['step'])
  })
})
