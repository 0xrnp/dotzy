import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { ON_A_SERVER } from '../../vite.config'
import { Markdown } from '.'

const given = vi.hoisted(() => ({ functions: [] as string[] }))

/** These run in the browser. A server component can hand them everything but a function. */
vi.mock('../side-note', async (load) => {
  const real = await load<typeof import('../side-note')>()
  const watch = <Props extends object>(name: string, props: Props) => {
    for (const [key, value] of Object.entries(props))
      if (typeof value === 'function') given.functions.push(`${name} ${key}`)
    return props
  }
  return {
    ...real,
    Footnotes: (props: Parameters<typeof real.Footnotes>[0]) => (
      <real.Footnotes {...watch('Footnotes', props)} />
    ),
    FootnoteRef: (props: Parameters<typeof real.FootnoteRef>[0]) => (
      <real.FootnoteRef {...watch('FootnoteRef', props)} />
    ),
  }
})

it('hands no function of its own to the browser, so that it works in a server component', () => {
  const html = renderToStaticMarkup(<Markdown>{'a[^1]\n\n[^1]: b'}</Markdown>)
  expect(html).toContain('aria-label="Footnote 1"')
  expect(html).toContain('Back to the text, footnote 1, place 1')
  expect(given.functions).toEqual([])
})

it('keeps every file that reads a text on the server, and those with state in the browser', () => {
  const files = import.meta.glob<string>('./*.{ts,tsx}', {
    query: '?raw',
    import: 'default',
    eager: true,
  })
  const own = Object.keys(files).filter((file) => !/test|demo|index/.test(file))
  const inBrowser = own.filter((file) =>
    /\b(?:createContext|use(?:State|Effect|DeferredValue)?)[(<]/.test(files[file] ?? ''),
  )
  const listed = ON_A_SERVER.filter((file) => file.startsWith('markdown/'))
  expect(listed.map((file) => file.replace('markdown/', ''))).toEqual(
    own
      .filter((file) => !inBrowser.includes(file))
      .map((file) => file.replace(/^\.\/|\.tsx?$/g, ''))
      .sort(),
  )
})
