import { render, screen } from '@testing-library/react'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Markdown, type MarkdownComponents, type MarkdownProps } from '.'
import { Reader } from './parse'
import { Sheet, styleOf } from './sheet'

const html = (text: string, props: MarkdownProps = {}) =>
  renderToStaticMarkup(<Markdown {...props}>{text}</Markdown>)

const Bold = ({ children, href }: ComponentPropsWithoutRef<'a'>) => <b title={href}>{children}</b>

const drawn: string[] = []
function Noted({ children }: { children?: ReactNode }) {
  drawn.push(String(children))
  return <code>{children}</code>
}

/** What a reader reads: without the names of buttons, of code, and of the wires. */
function words(text: string, props?: MarkdownProps) {
  const box = document.createElement('div')
  box.innerHTML = html(text, props)
  for (const extra of box.querySelectorAll('.dz-snippet-head, .dz-notes-list, .dz-hidden, svg'))
    extra.remove()
  return (box.textContent ?? '').replace(/\s+/g, ' ').trim()
}

const everything = `# Why the build got slow

Every file **starts its own database**, which takes _about_ ***0.4 seconds***. With ~~200~~ 214 files it adds up, as [the *log*](https://ci.example/runs/812 "Run 812") shows.[^1] See \`test/setup.ts\`, https://ci.example/docs and <https://ci.example/a>.

1. Start **one** database
2. Give each file its own schema:
   - \`create schema\` before
   - \`drop schema\` after

\`\`\`ts title="test/setup.ts" {1}
export const setup = () => sql(\`create\`)
\`\`\`

- [x] read the log
- [ ] ask **Mira**

> [!WARNING]
> Two files write to \`public\`. They fail **once**.

| Way          | In all    |
| :----------- | --------: |
| one database | **2.1 s** |

The time is $t = n \\cdot s$, so with $n = 214$:

$$
t = 214 \\cdot 0.4
$$

![Time of a build](/build.png "Minutes")

> A slow test is one that nobody runs.
>
> - said by *everyone*

---

Shall I make that change? See [the plan][plan] first.

[plan]: https://ci.example/plan

[^1]: Counted over **one week**.
`

afterEach(() => vi.restoreAllMocks())

describe('Markdown', () => {
  it('draws with the components of the library', () => {
    const { container } = render(<Markdown>{everything}</Markdown>)
    expect(screen.getByRole('heading', { level: 1, name: 'Why the build got slow' })).toBeTruthy()
    expect(screen.getByText('test/setup.ts', { selector: '.dz-snippet-name' })).toBeTruthy()
    expect(container.querySelector('mark.dz-snippet-line')).not.toBeNull()
    expect(container.querySelector('.dz-callout')?.textContent).toContain('Warning')
    expect(container.querySelector('.dz-callout')?.textContent).not.toContain('[!')
    expect(container.querySelector('.dz-mdx-table td:last-child')?.textContent).toBe('2.1 s')
    expect(screen.getByText('Minutes', { exact: false, selector: 'figcaption' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Done' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Not done' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Footnote 1' })).toBeTruthy()
  })

  it('takes whatever a page gives it', () => {
    for (const text of [undefined, null, 7, true, {}, [], new Map(), () => 1, Symbol('a')])
      expect(() => renderToString(<Markdown {...{ children: text as never }} />)).not.toThrow()
    expect(words(['a ', 'b'] as never)).toBe('a b')
    expect(words('')).toBe('')
  })

  it('moves its headings to the level of the page', () => {
    render(<Markdown headingLevel={3}>{'# a\n\n##### b'}</Markdown>)
    expect(screen.getByRole('heading', { level: 3, name: 'a' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 6, name: 'b' })).toBeTruthy()
  })

  it('draws an element with a component of the page', () => {
    render(
      <Markdown components={{ a: Bold, hr: 'i', input: 'input' }}>
        {'[a](/b)\n\n***\n\n- [x] c'}
      </Markdown>,
    )
    expect(screen.getByTitle('/b').tagName).toBe('B')
    expect(document.querySelector('i')).not.toBeNull()
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(true)
  })

  it('gives everything on a page an id of its own', () => {
    const text = '# a\n\nb[^1] c[^1]\n\n# a\n\n[^1]: d'
    const { container } = render(
      <>
        <Markdown>{text}</Markdown>
        <Markdown>{text}</Markdown>
      </>,
    )
    const ids = [...container.querySelectorAll('[id]')].map(({ id }) => id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const link of container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
      expect(ids).toContain(decodeURIComponent(link.hash.slice(1)))
  })

  it('has ids without scripts when it is given a prefix', () => {
    const page = html('# a b\n\n# a b\n\n[up](#a-b)', { idPrefix: 'one-' })
    expect(page).toContain('id="one-a-b"')
    expect(page).toContain('id="one-a-b-2"')
    expect(page.match(/href="#one-a-b"/g)).toHaveLength(2)
  })

  it('numbers notes as the text comes to them, and shows none that nothing points at', () => {
    const { container } = render(
      <Markdown>
        {'a[^b] c[^a b[^A]\n\n[^a]: one[^c]\n[^b]: two\n[^c]: three\n[^d]: four'}
      </Markdown>,
    )
    const notes = [...container.querySelectorAll('.dz-notes-list li')].map((li) => li.textContent)
    expect(notes.map((note) => note?.trim())).toEqual(['two', 'one3', 'three'])
  })
})

describe('text that nobody has checked', () => {
  it('does not load a picture when the function for pictures fails', () => {
    const images = (address: string) => new URL(address).host === 'a.b'
    const page = renderToStaticMarkup(
      <Markdown images={images}>{'![one](/b.png) ![two](https://a.b/c.png)'}</Markdown>,
    )
    expect(page).not.toContain('src="/b.png"')
    expect(page).toContain('one')
    expect(page).toContain('src="https://a.b/c.png"')
  })

  it('takes one word as the language of code, so that it cannot add classes', () => {
    const components: MarkdownComponents = { pre: 'pre' }
    const text = '```x&#32;fixed&#9;inset-0\na\n```'
    const { container } = render(<Markdown components={components}>{text}</Markdown>)
    expect(container.querySelector('code')?.classList).toHaveLength(1)
    expect(container.querySelector('code')?.className).toBe('language-x')
  })

  it('may name a note or a language like something that every object has', () => {
    for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      const text = `a[^${name}]\n\n[^${name}]: note\n\n[b][${name}]\n\n[${name}]: /c\n\n\`\`\`${name}\nd\n\`\`\`\n\n> [!${name}]\n> e`
      const { container, unmount } = render(<Markdown>{text}</Markdown>)
      expect(container.querySelector('.dz-notes-list li')?.textContent, name).toContain('note')
      expect(container.querySelector('a[href="/c"]')?.textContent, name).toBe('b')
      unmount()
    }
  })

  it('links only to the web, to mail and to this site', () => {
    const bad = [
      'javascript:alert(1)',
      'JaVaScRiPt:alert(1)',
      'java&#10;script:alert(1)',
      '&#1;javascript:alert(1)',
      'javascript&colon;alert(1)',
      'vbscript:a',
      'data:text/html,a',
      'file:///etc/passwd',
      'blob:https://a.example/b',
    ]
    for (const address of bad) {
      expect(html(`[a](<${address}>)`), address).not.toContain('href')
      expect(html(`[a]\n\n[a]: <${address}>`), address).not.toContain('href')
      expect(html(`![a](<${address}>)`, { images: 'all' }), address).not.toMatch(/src|href/)
    }
    for (const address of ['https://a.example', 'mailto:a@b.example', '/a', 'a/b?c#d', '#a', '?a'])
      expect(html(`[a](${address})`), address).toContain(`href="${address}"`)
  })

  it('loads no picture from another site unless it is told to', () => {
    const others = [
      'https://evil.example/a?secret',
      '//evil.example/a',
      '\\\\\\\\evil.example/a',
      '/\\\\evil.example/a',
      '/&#9;/evil.example/a',
      'https:evil.example/a',
      'HTTP://evil.example/a',
    ]
    for (const address of others) {
      expect(html(`![a](<${address}>)`), address).not.toContain('<img')
      expect(html(`[b ![a](<${address}>)](/c)`), address).not.toContain('<img')
    }
    expect(html('![a](https://b.example/c.png)')).toContain('a (picture on b.example)')
    expect(html('![a](/b.png) ![c](d.png)').match(/<img/g)).toHaveLength(2)
    expect(html('![a](https://b.example/c.png)', { images: 'all' })).toContain('<img')
    const images = (address: string) => address.startsWith('https://ours.example/')
    const page = html('![a](https://ours.example/a.png) ![b](/b.png)', { images })
    expect(page.match(/src="[^"]*"/g)).toEqual(['src="https://ours.example/a.png"'])
  })

  it('never makes HTML of HTML', () => {
    const text = '<script>alert(1)</script>\n\na <img src=x onerror=alert(1)> b'
    const { container, rerender } = render(<Markdown>{text}</Markdown>)
    expect(container.querySelector('script, img')).toBeNull()
    expect(container.textContent).toContain('<script>alert(1)</script>')
    rerender(<Markdown html="drop">{text}</Markdown>)
    expect(container.textContent).toBe('a  b')
  })

  it.each([
    ['quotes', `${'>'.repeat(10_000)} a\n\n# after`],
    ['lists', `# before\n\n${'- '.repeat(10_000)}a\n\n# after`],
    ['brackets', `${'['.repeat(20_000)}\n\n# after`],
    ['open signs', `${'**a _b '.repeat(5000)}\n\n# after`],
    ['one word', `${'a'.repeat(200_000)}\n\n# after`],
  ])('survives what is far too much: %s', (_, text) => {
    expect(html(text).includes('after</span>')).toBe(true)
    expect(html(text, { streaming: true }).includes('after</span>')).toBe(true)
  })
})

describe('formulas', () => {
  const renderMath = (tex: string, display: boolean): ReactNode => (
    <i data-display={display}>{tex}</i>
  )
  it('shows the source as code when nobody draws them', () => {
    expect(html('a $x^2$ b')).toContain('<code>x^2</code>')
    render(<Markdown>{'$$\nx^2\n$$'}</Markdown>)
    expect(screen.getByText('x^2').closest('.dz-snippet')).not.toBeNull()
  })

  it.each([
    ['a $x$ b', 'x', false],
    ['a $$x$$ b', 'x', false],
    ['a \\(x\\) b', 'x', false],
    ['$$x$$', 'x', true],
    ['$$\na\n\n- b\n$$', 'a\n\n- b', true],
    ['\\[\na \\\\\nb\n\\]', 'a \\\\\nb', true],
    ['> $$\n> a\n> $$', 'a', true],
    ['```math\na\n```', 'a', true],
  ])('%j', (text, tex, display) => {
    const { container } = render(<Markdown renderMath={renderMath}>{text}</Markdown>)
    const drawn = container.querySelector('i')
    expect([drawn?.textContent, drawn?.dataset.display]).toEqual([tex, String(display)])
    expect(container.querySelector('[role="img"]')?.getAttribute('aria-label') ?? null).toBe(
      display ? tex : null,
    )
  })

  it('leaves prices, names and brackets alone', () => {
    const text = 'From $5 to $10, $HOME and $PATH, \\$a. Not $5 but $x$'
    expect(words(text, { renderMath })).toBe('From $5 to $10, $HOME and $PATH, $a. Not $5 but x')
    expect(words('\\[a\\] \\(b\\)')).toBe('[a] (b)')
    expect(words('$$ is a lot\n\n# a', { renderMath })).toBe('$$ is a lota')
  })

  it('shows the source of one that cannot be drawn', () => {
    const broken = () => {
      throw new Error('bad TeX')
    }
    expect(html('a $x$ b', { renderMath: broken })).toContain('<code>x</code>')
  })
})

describe('while it streams', () => {
  // In parts, because all of it takes too long for one test on a slow machine.
  it.each([
    ['as code, first quarter', 1, 0, 0.25, undefined],
    ['as code, second quarter', 1, 0.25, 0.5, undefined],
    ['as code, third quarter', 1, 0.5, 0.75, undefined],
    ['as code, last quarter', 1, 0.75, 1, undefined],
    ['drawn', 5, 0, 1, (tex: string) => <i>{tex}</i>],
  ])('never shows half of anything, with formulas %s', (_, step, from, to, renderMath) => {
    const whole = words(everything, { renderMath })
    let before = ''
    const last = Math.ceil(everything.length * to)
    for (let i = Math.max(1, Math.floor(everything.length * from)); i <= last; i += step) {
      const now = words(everything.slice(0, i), { streaming: true, renderMath })
      const end = JSON.stringify(everything.slice(Math.max(0, i - 20), i))
      expect(whole.startsWith(now), `${end} shows ${now.slice(-30)}`).toBe(true)
      expect(now.length >= before.length, `${end} takes words back`).toBe(true)
      before = now
    }
    expect(words(everything, { streaming: true, renderMath })).toBe(whole)
  })

  it('leads nowhere while an address still grows, whatever stands around it', () => {
    for (const [open, close] of [
      ['', ''],
      ['**', '**'],
      ['*a ~~', '~~*'],
      ['- _', '_'],
      ['| a |\n| - |\n| **', '** |'],
      ['"', '"'],
    ]) {
      const address = 'https://bank.example.evil.test/a?b=c.'
      const text = `${open}${address}`
      for (let i = 1; i <= text.length; i++)
        expect(html(text.slice(0, i), { streaming: true }), text.slice(0, i)).not.toContain('<a')
      const after = html(`${text}${close} b`, { streaming: true })
      expect(after, text).toContain('href="https://bank.example.evil.test/a?b=c"')
    }
  })

  it.each([
    'Way | Time\n-- | --\nslow | `2`\nfast | 1\n\nend',
    'above\n\na|b|\n:-:|---|\nc|d|\n',
    '| a | b |\n| - | - |\n| `c\\|d` | e\\|f |\n| g | h |\n',
    'one\\\ntwo\\\r\nthree',
    '- one\\\n  two',
  ])('never shows a sign that turns out to be none: %j', (text) => {
    const whole = words(text)
    for (let i = 1; i <= text.length; i++) {
      const now = words(text.slice(0, i), { streaming: true })
      expect(whole.startsWith(now), `${JSON.stringify(text.slice(0, i))} shows ${now}`).toBe(true)
    }
    expect(words(text, { streaming: true })).toBe(whole)
  })

  it('shows a line with a pipe that is no table', () => {
    const text = 'It takes a string | number, and gives back'
    expect(words(`${text}\na`, { streaming: true })).toBe(`${text} a`)
    expect(words(text, { streaming: false })).toBe(text)
    const long = `${'word '.repeat(20)}a | b`
    expect(words(long, { streaming: true })).toBe(long)
  })

  it.each([
    ['a **b', 'a <strong>b</strong>'],
    ['a **b *c', 'a <strong>b <em>c</em></strong>'],
    ['a `b', 'a <code>b</code>'],
    ['a ~~b', 'a <del>b</del>'],
    ['a [b](https://c', 'a b'],
    ['a ![b](https://c', 'a'],
    ['a **', 'a'],
    ['a &am', 'a'],
    ['a list[0', 'a list[0'],
    ['a 2 * 3', 'a 2 * 3'],
    ['a snake_case', 'a snake_case'],
    ['a costs $5 and', 'a costs $5 and'],
    ['a https://b.example/c', 'a https://b.example/c'],
    ['a\n-', 'a'],
    ['a\n1', 'a'],
  ])('%j', (text, inside) => {
    expect(html(text, { streaming: true })).toContain(`<p>${inside}</p>`)
  })

  it('does not take the signs in the text for its own once it is over', () => {
    const { container, rerender } = render(<Markdown streaming>a **b</Markdown>)
    expect(container.textContent).toBe('a b')
    rerender(<Markdown streaming={false}>a **b</Markdown>)
    expect(container.textContent).toBe('a **b')
  })

  it('knows the number of a note and the words of a link before they lead anywhere', () => {
    const start = 'a[^x] [b][c]\n\nd'
    const { container, rerender } = render(<Markdown streaming>{start}</Markdown>)
    expect(container.textContent).toBe('a1 bd')
    expect(container.querySelector('a')).toBeNull()
    rerender(<Markdown streaming>{`${start}\n\n[c]: /e\n\n[^x]: f`}</Markdown>)
    expect(screen.getByRole('link', { name: 'b' }).getAttribute('href')).toBe('/e')
    expect(screen.getByRole('link', { name: 'Footnote 1' })).toBeTruthy()
    rerender(<Markdown streaming={false}>{start}</Markdown>)
    expect(container.textContent).toBe('a[^x] [b][c]d')
  })

  it('draws a finished block, and a finished item of a list, only once', () => {
    drawn.length = 0
    const text = '`a`\n\n- `b`\n- `c`\n- d\n\nand many more words'
    const { rerender } = render(<Markdown streaming components={{ code: Noted }} />)
    for (let i = 1; i <= text.length; i++)
      rerender(
        <Markdown streaming components={{ code: Noted }}>
          {text.slice(0, i)}
        </Markdown>,
      )
    const count = (name: string) => drawn.filter((each) => each === name).length
    expect(count('a')).toBeLessThan(8)
    expect(count('b')).toBeLessThan(8)
    drawn.length = 0
    rerender(
      <Markdown streaming={false} components={{ code: Noted }}>
        {text}
      </Markdown>,
    )
    expect(drawn).toEqual([])
  })

  it('keeps the element and the focus in what is finished', () => {
    const start = '- [c](/d)\n- a\n\n  ```ts\n  b\n  ```\n'
    const { container, rerender } = render(<Markdown streaming>{start}</Markdown>)
    const copy = screen.getByRole('button', { name: 'Copy' })
    copy.focus()
    const block = container.querySelector('pre')
    for (const more of ['- e', '- e\n- f\n', '- e\n- f\n\ng\n\nh'])
      rerender(<Markdown streaming>{start + more}</Markdown>)
    rerender(<Markdown streaming={false}>{`${start}- e\n- f\n\ng\n\nh`}</Markdown>)
    expect(container.querySelector('pre')).toBe(block)
    expect(document.activeElement).toBe(copy)
    expect(container.querySelectorAll('ul')).toHaveLength(1)
  })

  it('keeps an item from its first word on', () => {
    const { container, rerender } = render(<Markdown streaming>{'- a\n- b'}</Markdown>)
    const item = container.querySelectorAll('li')[1]
    for (const text of ['- a\n- b c\n', '- a\n- b c\n- d\n- e'])
      rerender(<Markdown streaming>{text}</Markdown>)
    expect(container.querySelectorAll('li')[1]).toBe(item)
    expect(item?.textContent).toBe('b c')
  })

  it('says that it is busy, and announces nothing', () => {
    const { container } = render(<Markdown streaming>a</Markdown>)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    expect(container.querySelector('[aria-live], [role="status"], [role="alert"]')).toBeNull()
  })
})

describe('Reader', () => {
  const ways = { streaming: false, backslashMath: false, dropHtml: false, idPrefix: undefined }
  const same = (text: string, reader: Reader) => {
    const page = (read: Reader) => {
      const parsed = read.read(text, ways)
      return renderToStaticMarkup(<Sheet parsed={parsed} look={styleOf({})} />)
    }
    expect(page(reader)).toEqual(page(new Reader()))
  }

  it('reads a text in steps as it reads the whole', () => {
    const reader = new Reader()
    for (let i = 0; i <= everything.length; i += 7) {
      reader.read(everything.slice(0, i), { ...ways, streaming: true })
      same(everything.slice(0, i), reader)
    }
  })

  it('reads again only what a change touches', () => {
    const reader = new Reader()
    const before = reader.read(everything, ways).blocks
    const changed = everything.replace('- said by', '- maybe said by')
    const after = reader.read(changed, ways).blocks
    expect(after[0]).toBe(before[0])
    expect(after[1]).toBe(before[1])
    same(changed, reader)
    same('', reader)
    same(everything, reader)
  })

  it('finds the address of a link far behind it, and forgets it again', () => {
    const reader = new Reader()
    const far = `[a]\n\n${'word '.repeat(10_000)}\n\nb\n\n`
    expect(reader.read(far, ways).blocks[0]?.targets.size).toBe(0)
    expect(reader.read(`${far}[a]: /b\n`, ways).blocks[0]?.targets.size).toBe(1)
    expect(reader.read(far, ways).blocks[0]?.targets.size).toBe(0)
  })
})
