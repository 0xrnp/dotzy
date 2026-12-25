import { fromMarkdown } from 'mdast-util-from-markdown'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Markdown } from '.'
import { fewerSigns } from './limits'
import type { Construct } from './math'
import { Reader } from './parse'
import { completed } from './pending'

const work = vi.hoisted(() => ({ reads: 0, characters: 0 }))

vi.mock('mdast-util-from-markdown', async (load) => {
  const real = await load<{ fromMarkdown: typeof fromMarkdown }>()
  return {
    ...real,
    fromMarkdown: (text: string, options: Parameters<typeof fromMarkdown>[1]) => {
      work.reads += 1
      work.characters += text.length
      return real.fromMarkdown(text, options)
    },
  }
})

beforeEach(() => {
  work.reads = 0
  work.characters = 0
})

const SIZE = 20_000
const fill = (unit: string | ((i: number) => string), size = SIZE) => {
  let out = ''
  for (let i = 0; out.length < size; i++) out += typeof unit === 'string' ? unit : unit(i)
  return out
}
const drawn = (text: string, streaming?: boolean) =>
  renderToStaticMarkup(<Markdown streaming={streaming}>{text}</Markdown>)
const count = (html: string, part: string) => html.split(part).length - 1
const options = {
  streaming: false,
  backslashMath: false,
  dropHtml: false,
  idPrefix: undefined,
}

describe('a short text made to be huge or slow', () => {
  const huge: Record<string, string> = {
    'an address used many times': `${fill('[a]')}\n\n[a]: /${'x'.repeat(SIZE)}`,
    'a picture used many times': `${fill('![a]')}\n\n[a]: /${'x'.repeat(SIZE)}`,
    'short rows under a wide header': `${'|a'.repeat(SIZE / 8)}|\n${'|-'.repeat(SIZE / 8)}|\n${fill('|\n')}`,
    tasks: fill('- [ ] a\n'),
    headings: fill('# a\n'),
    fences: fill('```\n```\n'),
    'coloured signs': `\`\`\`js\n${fill('a;')}`,
    'marks of one note': `${fill('[^a]')}\n\n[^a]: b`,
    'formulas on lines of their own': fill('$$\n$$\n'),
  }
  for (const [name, text] of Object.entries(huge))
    it(`becomes no more than the room there is: ${name}`, () => {
      for (const streaming of [undefined, true])
        expect(drawn(text, streaming).length).toBeLessThan(400_000 + 20 * text.length)
    })

  it('keeps the words of what is over the limit', () => {
    const html = drawn(`${fill((i) => `# word${i}\n`)}# last`)
    expect(html).toContain('<h1>last</h1>')
    expect(html).toMatch(/<h1>word\d+<\/h1>/)
  })

  it('leaves a long list of tasks and a long file of code as they are', () => {
    expect(count(drawn('- [ ] buy milk\n'.repeat(200)), 'dz-markdown-task-text')).toBe(200)
    const code = `\`\`\`ts\n${"  const answer = await ask('a question', { limit: 20 })\n".repeat(1000)}\`\`\``
    expect(count(drawn(code), 'dz-snippet-line')).toBe(1000)
  })

  it('gives up on signs without a partner after five hundred', () => {
    expect(count(drawn('*a* '.repeat(200)), '<em>')).toBe(200)
    const html = drawn(`${'*a* '.repeat(5000)}end`)
    expect(count(html, '<em>')).toBeLessThanOrEqual(250)
    expect(html).toContain('*a* end')
    expect(completed('*a_ '.repeat(20), options)).not.toBe('*a_ '.repeat(20))
    expect(drawn('*a_ '.repeat(2000), true)).toContain('*a_ *a_')
  })

  it('does not look back from every word to a bracket that never closes', () => {
    let looks = 0
    const looking: Construct = {
      tokenize: (_effects, _ok, nok) => (code) => {
        looks += 1
        return nok(code)
      },
    }
    const words = 'a '.repeat(2000)
    const read = (text: string) => {
      looks = 0
      fromMarkdown(text, { extensions: [{ text: { 97: looking } }, fewerSigns()] })
      return looks
    }
    expect(read(words)).toBe(2000)
    expect(read(`[ ${words}`)).toBeLessThanOrEqual(500)
    expect(drawn(`[ ${words} *b* www.a.com`)).toContain('<em>b</em> <a href="http://www.a.com"')
  })

  it('does not follow a thousand lists and quotes into each other', () => {
    for (const unit of ['> - ', '> ', '- ', '>', '1. > ']) {
      const html = drawn(unit.repeat(1000))
      expect(count(html, '<blockquote') + count(html, '<ul') + count(html, '<ol')).toBe(0)
    }
    expect(work.reads).toBe(0)
  })

  it('reads a text about once, however its notes and links lead to each other', () => {
    const shapes = [
      fill((i) => `[^${i}]\n\n[^${i}]: a\n\n`),
      fill((i) => `[^${i}]: [^${i + 1}]\n\n`),
      fill((i) => `- [^${i}]: [^${i + 1}]\n\n`),
      fill((i) => `[a${i}]\n\n[a${i}]: /b\n\n`),
    ]
    for (const text of shapes) {
      work.reads = 0
      new Reader().read(text, options)
      expect(work.reads).toBeLessThan(40)
    }
  })

  it('keeps a long paragraph, and a table with a long first line, in one', () => {
    const line = `${'word '.repeat(15)}\n`
    const { blocks } = new Reader().read(`${line.repeat(150)}\nend`, options)
    expect(blocks.map((block) => block.node.type)).toEqual(['paragraph', 'paragraph'])
    const row = `|${'a long name of a column|'.repeat(200)}\n`
    const table = `${row}|${'-|'.repeat(200)}\n${row}`
    expect(new Reader().read(table, options).blocks.map(({ node }) => node.type)).toEqual(['table'])
  })

  it('does not hide a long text because of one bracket', () => {
    const words = 'word '.repeat(400)
    expect(drawn(`![${words}`, true)).toContain(words.trim())
  })
})
