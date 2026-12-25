import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Editor } from '.'

const box = () => screen.getByRole('textbox', { name: 'Notes' })
/** The first of what describes the box. The last one says how to leave it. */
const described = () =>
  document.getElementById(box().getAttribute('aria-describedby')?.split(' ')[0] ?? '')?.textContent
const sent = (container: HTMLElement) => container.querySelector('textarea')?.value

/** Puts the cursor in the text, after `text`. */
function cursorAt(text: string, end = text.length) {
  const walker = document.createTreeWalker(box(), NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = node.textContent?.indexOf(text) ?? -1
    if (at < 0) continue
    act(() => {
      box().focus()
      document.getSelection()?.collapse(node, at + end)
      document.dispatchEvent(new Event('selectionchange'))
    })
    return
  }
  throw new Error(`no ${text}`)
}

const paste = (data: { text?: string; html?: string; files?: File[] }) =>
  fireEvent.paste(box(), {
    clipboardData: {
      files: data.files ?? [],
      getData: (type: string) => (type === 'text/html' ? data.html : data.text) ?? '',
    },
  })

describe('Editor', () => {
  it('shows the Markdown, and leaves it as it was written until it is edited', () => {
    const change = vi.fn()
    const value = '* one\n* two'
    const { container } = render(
      <Editor label="Notes" name="notes" value={value} onValueChange={change} />,
    )
    expect(box().querySelectorAll('li')).toHaveLength(2)
    expect(sent(container)).toBe(value)
    expect(change).not.toHaveBeenCalled()
  })

  it('gives Markdown from the toolbar, and undoes it', async () => {
    const user = userEvent.setup()
    const change = vi.fn()
    render(<Editor label="Notes" defaultValue="milk" onValueChange={change} />)
    cursorAt('milk')
    await user.click(screen.getByRole('button', { name: 'Block: Text' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Bulleted list' }))
    expect(change).toHaveBeenLastCalledWith('- milk')
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(change).toHaveBeenLastCalledWith('milk')
  })

  it('takes a new value from the page', () => {
    const { rerender } = render(<Editor label="Notes" value="one" />)
    rerender(<Editor label="Notes" value="## two" />)
    expect(box().querySelector('h2')?.textContent).toContain('two')
  })

  it('goes back to the start when its form is reset, unless the page says no', async () => {
    const change = vi.fn()
    const { container } = render(
      <>
        <form id="f" />
        <Editor label="Notes" name="notes" form="f" defaultValue="start" onValueChange={change} />
      </>,
    )
    cursorAt('start')
    paste({ text: ' and more' })
    expect(sent(container)).toBe('start and more')
    const form = container.querySelector('form')
    const no = (event: Event) => event.preventDefault()
    form?.addEventListener('reset', no)
    act(() => form?.reset())
    await act(() => new Promise((done) => setTimeout(done)))
    expect(box()?.textContent).toContain('start and more')
    form?.removeEventListener('reset', no)
    act(() => form?.reset())
    await act(() => new Promise((done) => setTimeout(done)))
    expect(box()?.textContent).not.toContain('more')
    expect(sent(container)).toBe('start')
    expect(change).toHaveBeenLastCalledWith('start')
  })

  it('says its description, then its error', () => {
    const { rerender } = render(<Editor label="Notes" description="For the team" />)
    expect(described()).toBe('For the team')
    rerender(<Editor label="Notes" description="For the team" error="Write something" />)
    expect(described()).toBe('Write something')
    expect(box()?.getAttribute('aria-invalid')).toBe('true')
  })

  it('cannot be written in when read only or disabled', () => {
    const { rerender, container } = render(<Editor label="Notes" name="n" readOnly />)
    expect(box()?.getAttribute('contenteditable')).toBe('false')
    expect(box()?.getAttribute('aria-readonly')).toBe('true')
    expect(box()?.getAttribute('tabindex')).toBe('0')
    expect(screen.queryByRole('toolbar')).toBeNull()
    rerender(<Editor label="Notes" name="n" disabled />)
    expect(box()?.getAttribute('aria-disabled')).toBe('true')
    expect(box()?.getAttribute('tabindex')).toBeNull()
    expect(container.querySelector('textarea')).toHaveProperty('disabled', true)
  })

  it('is the text as Markdown shows it on a server, with the value for the form', () => {
    const html = renderToString(<Editor label="Notes" name="n" defaultValue="## Plan" />)
    expect(html).toContain('dz-markdown')
    expect(html).toMatch(/<h2[^>]*>.*Plan/)
    expect(html).toMatch(/<textarea[^>]*name="n"[^>]*>## Plan/)
  })

  it('lists blocks after a slash, and takes one with the keys', () => {
    const change = vi.fn()
    render(<Editor label="Notes" onValueChange={change} />)
    act(() => box().focus())
    paste({ text: '/head' })
    const first = screen.getByRole('option', { name: 'Heading 1' })
    expect(first.getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(box(), { key: 'ArrowDown' })
    expect(box().getAttribute('aria-activedescendant')).toBe(
      screen.getByRole('option', { name: 'Heading 2' }).id,
    )
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(box().querySelector('h2')).not.toBeNull()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(box()?.textContent).not.toContain('/head')
  })

  it('closes the list with Escape', () => {
    render(<Editor label="Notes" />)
    act(() => box().focus())
    paste({ text: '/' })
    fireEvent.keyDown(box(), { key: 'Escape' })
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(box()?.textContent).toContain('/')
  })

  it('cleans pasted HTML to what it knows, without links that can do harm', () => {
    const change = vi.fn()
    render(<Editor label="Notes" onValueChange={change} />)
    act(() => box().focus())
    paste({
      html: [
        '<h2 style="color:red" onclick="x()">Title</h2><script>bad()</script>',
        '<p><a href="javascript:x()">one</a> <a href="/ok">two</a> <b>three</b></p>',
        '<img src="data:image/svg+xml,x"><img src="javascript:x" onerror="x()">',
        '<p><code data-dz-raw><img src=x onerror=y></code></p>',
        '<pre data-dz-raw>&lt;script&gt;x&lt;/script&gt;</pre>',
      ].join(''),
    })
    const written = String(change.mock.lastCall?.[0])
    expect(written).toContain('## Title')
    expect(written).toContain('one [two](/ok) **three**')
    expect(written).not.toMatch(/javascript|data:|onerror|bad\(\)/)
    // As code it is only words, never HTML.
    expect(written).toContain('```\n<script>x</script>\n```')
  })

  it('makes no link of an address that can do harm', () => {
    const change = vi.fn()
    render(<Editor label="Notes" defaultValue="go" onValueChange={change} />)
    cursorAt('go')
    fireEvent.keyDown(box(), { key: 'k', ctrlKey: true })
    const address = screen.getByRole('textbox', { name: 'Address of the link' })
    fireEvent.change(address, { target: { value: ' JavaScript:alert(1)' } })
    fireEvent.keyDown(address, { key: 'Enter' })
    expect(screen.getByText('This address cannot be used')).toBeTruthy()
    expect(change).not.toHaveBeenCalled()
    fireEvent.change(address, { target: { value: 'https://a.example/x' } })
    fireEvent.keyDown(address, { key: 'Enter' })
    expect(change).toHaveBeenLastCalledWith('go<https://a.example/x>')
  })

  it('gives no address that can do harm to a link from the text, and loads no picture from elsewhere', () => {
    const { container } = render(
      <Editor label="Notes" defaultValue="[a](javascript:x) ![p](https://far.example/p.png)" />,
    )
    expect(box().querySelector('a')?.getAttribute('href')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(box()?.textContent).toContain('p')
  })

  it('keeps newer typing when an earlier value comes back late, and takes a real change', () => {
    const change = vi.fn()
    const { rerender } = render(<Editor label="Notes" value="a" onValueChange={change} />)
    cursorAt('a')
    paste({ text: 'b' })
    paste({ text: 'c' })
    rerender(<Editor label="Notes" value="ab" onValueChange={change} />)
    expect(box().textContent).toBe('abc')
    rerender(<Editor label="Notes" value="abc" onValueChange={change} />)
    expect(box().textContent).toBe('abc')
    rerender(<Editor label="Notes" value="ab" onValueChange={change} />)
    expect(box().textContent).toBe('ab')
  })

  /** A clipboard that keeps what is copied, as a browser does. */
  const clipboard = () => {
    const kept = new Map<string, string>()
    return {
      files: [],
      clearData: () => kept.clear(),
      setData: (type: string, data: string) => kept.set(type, data),
      getData: (type: string) => kept.get(type) ?? '',
    }
  }

  it('means the same after it is cut and pasted back', () => {
    const value = [
      '> [!WARNING]\n> wet',
      '<kbd>K</kbd> key',
      '<!-- todo -->',
      '<div>x</div>',
      '- a\n\n- b',
      '![p](https://far.example/p.png "T")',
    ].join('\n\n')
    const change = vi.fn()
    render(<Editor label="Notes" defaultValue={value} onValueChange={change} />)
    act(() => box().focus())
    fireEvent.keyDown(box(), { key: 'a', ctrlKey: true })
    const clipboardData = clipboard()
    fireEvent.cut(box(), { clipboardData })
    expect(change).toHaveBeenLastCalledWith('')
    fireEvent.paste(box(), { clipboardData })
    expect(change).toHaveBeenLastCalledWith(value)
  })

  it('takes no source from a page that claims to be this editor', () => {
    const change = vi.fn()
    render(<Editor label="Notes" defaultValue="mine" onValueChange={change} />)
    act(() => box().focus())
    fireEvent.keyDown(box(), { key: 'a', ctrlKey: true })
    fireEvent.copy(box(), { clipboardData: clipboard() })
    paste({
      text: 'other words',
      html: [
        '<div data-pm-slice="0 0 []"><p><code data-dz-raw>[^a]</code></p>',
        '<pre data-dz-raw>$$x$$</pre>',
        '<blockquote data-kind="<script>"><p>q</p></blockquote>',
        '<blockquote data-kind="tip"><p><a href="javascript:x()">t</a></p></blockquote></div>',
      ].join(''),
    })
    const written = String(change.mock.lastCall?.[0])
    expect(written).toContain('`[^a]`')
    expect(written).toContain('```\n$$x$$\n```')
    expect(written).toContain('> q')
    expect(written).toContain('> [!TIP]\n> t')
    expect(written).not.toMatch(/script/)
  })

  it('says how to leave the text', () => {
    render(<Editor label="Notes" />)
    const ids = box().getAttribute('aria-describedby')?.split(' ') ?? []
    expect(ids.map((id) => document.getElementById(id)?.textContent).join()).toContain(
      'Escape and then Tab',
    )
  })

  const file = new File(['x'], 'hills.png', { type: 'image/png' })

  it('puts in a picture at the address that the page gives', async () => {
    const change = vi.fn()
    render(<Editor label="Notes" onValueChange={change} onPictureAdd={async () => '/hills.png'} />)
    act(() => box().focus())
    paste({ files: [file] })
    await act(() => Promise.resolve())
    expect(change).toHaveBeenLastCalledWith('![hills.png](/hills.png)')
  })

  it.each([
    ['fails', () => Promise.reject(new Error('no'))],
    ['gives an unsafe address', () => 'javascript:x'],
  ])('says so when adding a picture %s', async (_, add) => {
    const change = vi.fn()
    render(<Editor label="Notes" onValueChange={change} onPictureAdd={add} />)
    act(() => box().focus())
    paste({ files: [file] })
    expect(await screen.findByText('The picture could not be added')).toBeTruthy()
    expect(change).not.toHaveBeenCalled()
  })
})
