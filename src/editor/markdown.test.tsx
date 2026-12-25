import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Markdown } from '../markdown'
import { readMarkdown } from './read'
import { makeSchema } from './schema'
import { writer } from './write'

const schema = makeSchema(() => 'own')
const write = writer()
const round = (text: string) => write(readMarkdown(schema, text))
const drawn = (text: string) =>
  renderToStaticMarkup(createElement(Markdown, null, text)).replace(/\n/g, ' ')

/** What `Markdown` can show, mostly as its own tests write it. */
const SAME_PICTURE = [
  '# one\n###### six',
  'one\n===\n\ntwo\n---',
  'a\nb',
  'a  \nb\\\nc',
  '***\n- - -\n___',
  '> a\nb\n\nc',
  '> > a',
  '    a\n\n    b',
  '~~~js\na\n```\n~~~',
  '```ts title="a b.ts" {2,4-5}\nx\n```',
  '- a\n- b',
  '- a\n\n- b',
  '- a\n* b',
  '1. a\n\n1) b',
  '3. a\n4. b',
  '- a\n  - b\n    - c',
  '- > a\n- # b',
  '1986\\. A year',
  '*a* _b_ **c** __d__ ***e*** ~~f~~',
  '**a *b* c**',
  'snake_case_name 2 * 3 * 4',
  'it costs \\$5 and \\$6',
  '2\\. no\n\n\\- no\n\n\\# no',
  '[**e** f](/g) <https://a.example> www.b.example',
  '![a](/b.png "c")',
  '- [ ] a\n- [x] b',
  '| a | b |\n| :- | -: |\n| 1 \\| 2 | `x\\|y` |\n| 3 | |',
  '> [!NOTE]\n> words',
  '> [!TIP]\n>\n> - a\n> - b',
  '> [!WARNING]\n> **bold** start',
  '[a][r] ![p][r]\n\n[r]: /x.png "T"',
  'a[^1]\n\n[^1]: the note\n    goes on',
  '$a_1 + b$ and $$c$$',
  '$$\nx^2\n$$',
  '> $$\n> x\n> $$',
  'a <span>b</span> c',
  '| a |\n| - |\n| b<br>c |',
  '---\ntitle: x\n---\n\n# a',
  '````\n```\n````',
]

describe('a round trip through the editor', () => {
  it.each(SAME_PICTURE)('keeps what %j shows, and is stable', (text) => {
    const once = round(text)
    expect(drawn(once)).toBe(drawn(text))
    expect(round(once)).toBe(once)
  })

  it('keeps what it does not know as it was written', () => {
    const text = [
      '<div class="x">\n  <b>hi</b>\n</div>',
      'A mark[^n] and $x_1$.',
      '$$\n\\sum_i x_i\n$$',
      '[^n]: Kept *as is*.',
    ].join('\n\n')
    expect(round(text)).toBe(text)
  })

  it('writes two lists in a row as two', () => {
    expect(round('- a\n\n* b')).toBe('- a\n\n* b')
  })

  it('reads a long list that the parser gives in parts as one list', () => {
    const list = Array.from({ length: 900 }, (_, i) => `- item ${i}`).join('\n')
    expect(readMarkdown(schema, list).childCount).toBe(1)
    expect(round(list)).toBe(list)
  })

  it('takes any text', () => {
    for (const text of ['', '   ', '>', '- ', '#', '|', '![](', `${'> '.repeat(200)}x`])
      expect(() => round(text)).not.toThrow()
  })
})
