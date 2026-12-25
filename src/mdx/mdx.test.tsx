import { render, screen } from '@testing-library/react'
import type { ComponentType, JSX } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { mdxComponents as md } from '.'
import { readLines } from './mdx'

type Tags = JSX.IntrinsicElements
/** As `@types/mdx` and `react-markdown` declare them. Neither is a dependency. */
type ForMdx = { [Tag in keyof Tags]?: ComponentType<Tags[Tag]> | keyof Tags }
type ForReactMarkdown = {
  [Tag in keyof Tags]?: ComponentType<Tags[Tag] & { node?: object | undefined }> | keyof Tags
}
md satisfies ForMdx
md satisfies ForReactMarkdown

describe('mdxComponents', () => {
  it('makes a code block of a fence, with its title and marked lines', () => {
    const { container } = render(
      <md.pre>
        <md.code className="hljs language-ts" data-title="a.ts" data-lines="2-3">
          {'const a = 1\nconst b = 2\nconst c = 3\n'}
        </md.code>
      </md.pre>,
    )
    expect(screen.getByText('a.ts')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy()
    expect(container.querySelector('code')?.textContent).toBe(
      'const a = 1\nconst b = 2\nconst c = 3',
    )
    expect(container.querySelectorAll('mark')).toHaveLength(2)
  })

  it('reads line numbers and ignores what is not one', () => {
    expect(readLines('2,4-6')).toEqual([2, 4, 5, 6])
    expect(readLines('')).toEqual([])
    expect(readLines('x, 9-3, 0, 1-99999999, 7')).toEqual([7])
    expect(readLines('1-3,2-4,2')).toEqual([1, 2, 3, 4])
    expect(readLines('1-999,'.repeat(5000))).toHaveLength(999)
    const steps = vi.spyOn(Set.prototype, 'add')
    readLines('1-999,'.repeat(5000))
    expect(steps.mock.calls.length).toBeLessThan(20_000)
    steps.mockRestore()
  })

  it('makes a figure of a picture with a title, and takes it out of its paragraph', () => {
    const { container } = render(
      <md.p>
        <md.img src="a.png" alt="hills" title="The hills" />
      </md.p>,
    )
    expect(screen.getByRole('figure').textContent).toContain('The hills')
    expect(container.querySelector('p')).toBeNull()
  })

  it('keeps the paragraph of a picture without a title, and raw HTML in a pre', () => {
    const { container } = render(
      <>
        <md.p>
          <md.img src="a.png" alt="hills" />
        </md.p>
        <md.pre>
          <b>Hello</b> world
        </md.pre>
      </>,
    )
    expect(container.querySelector('p > img')).not.toBeNull()
    expect(container.querySelector('pre')?.innerHTML).toBe('<b>Hello</b> world')
  })

  it('leaves a picture in a sentence in the sentence', () => {
    const { container } = render(
      <md.p>
        See <md.img src="a.png" alt="hills" title="The hills" /> or{' '}
        <md.a href="/b">
          <md.img src="b.png" alt="more hills" title="More hills" />
        </md.a>
      </md.p>,
    )
    expect(container.querySelector('p > img')?.getAttribute('title')).toBe('The hills')
    expect(container.querySelector('p > a > img')?.getAttribute('title')).toBe('More hills')
    expect(screen.queryByRole('figure')).toBeNull()
  })

  it('passes nothing of react-markdown on to the page', () => {
    const node = { type: 'element' }
    const html = renderToStaticMarkup(
      <>
        <md.h2 node={node}>Leases</md.h2>
        <md.blockquote node={node}>
          <md.p node={node}>words</md.p>
        </md.blockquote>
        <md.table node={node} />
        <md.hr node={node} />
        <md.a node={node} href="/x">
          x
        </md.a>
        <md.ul node={node}>
          <md.li node={node}>one</md.li>
        </md.ul>
        <md.kbd node={node}>Ctrl+K</md.kbd>
      </>,
    )
    expect(html).not.toContain('node=')
    expect(html).toContain('id="leases"')
    expect(html).toContain('<blockquote><p>words</p></blockquote>')
    expect(html).toContain('Control K')
  })
})
