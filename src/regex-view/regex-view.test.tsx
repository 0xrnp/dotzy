import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { RegexView } from '.'
import demo from './regex-view.demo'

/** The nested list, with two spaces for each step inwards. */
function told(list: Element | null | undefined, depth = 0): string[] {
  return [...(list?.children ?? [])].flatMap((item) => {
    const own = [...item.childNodes]
      .filter(({ nodeType }) => nodeType === Node.TEXT_NODE)
      .map(({ textContent }) => textContent)
      .join('')
    const inside = [...item.children].flatMap((next) => told(next, depth + 1))
    return [`${'  '.repeat(depth)}${own}`, ...inside]
  })
}
const outline = () => told(screen.queryAllByRole('list')[0])
const said = () => screen.getByRole('status').textContent
const boxes = () => [...document.querySelectorAll('.dz-regex-box')].map((box) => box.textContent)

describe('RegexView', () => {
  it('reads the pattern in order, as a nested list', () => {
    render(<RegexView label="Date" pattern={/^(?<year>\d{4})-(0[1-9]|1[0-2])? .*?$/} />)
    expect(screen.getByRole('figure', { name: 'Date' })).toBeTruthy()
    expect(outline()).toEqual([
      'start',
      'group 1, year',
      '  a digit, 4 times',
      '“-”',
      'group 2, optional',
      '  way 1 of 2',
      '    “0”',
      '    any digit 1 to 9',
      '  way 2 of 2',
      '    “1”',
      '    any digit 0 to 2',
      'a space',
      'anything but a line break, any number of times, as few as possible',
      'end',
    ])
    expect(said()).toBe('')
  })

  it('says what each box means in plain words', () => {
    const { rerender } = render(<RegexView label="Words" pattern="" />)
    const wordsOf = (pattern: string, flags = '') => {
      rerender(<RegexView label="Words" pattern={pattern} flags={flags} />)
      return boxes()
    }
    expect(wordsOf('[a-z][0-9][x][^"][]')).toEqual([
      'any letter a to z',
      'any digit 0 to 9',
      'x',
      'anything but"',
      'nothing',
    ])
    expect(wordsOf(String.raw`[\w a-z0-9,.\t][!-~]`)).toEqual([
      'one ofa to z, 0 to 9\na letter, digit or _\na space\na tab\n, .',
      'one of! to ~',
    ])
    expect(wordsOf(String.raw`\n\u200b\0\1 end `)).toEqual([
      'a line break',
      'the character U+200B',
      'a null character',
      'the character U+0001',
      '“ end ”',
    ])
    expect(wordsOf('^.$', 'ms')).toEqual(['start of a line', 'any character', 'end of a line'])
    expect(wordsOf(String.raw`(?<n>a)\k<n>\p{Lu}`, 'u')).toEqual([
      'a',
      'the text of group n again',
      'a character that is Lu',
    ])
    expect(wordsOf('[[a-z]--[aeiou]]', 'v')).toEqual(['not explained[[a-z]--[aeiou]]'])
  })

  it('names what looks around, and counts in words', () => {
    render(
      <RegexView
        label="Around"
        pattern="(?<=a)(?<!b)(?=c)(?!d)(?i:e)f{2}g{2,}h{0,3}i{2,4}j{0}k{1}"
      />,
    )
    expect(outline().filter((line) => !line.startsWith(' '))).toEqual([
      'if this is just before',
      'if this is not just before',
      'if this comes next',
      'if this does not come next',
      'with flags i',
      '“f”, 2 times',
      '“g”, 2 or more times',
      '“h”, up to 3 times',
      '“i”, 2 to 4 times',
      '“j”, never',
      '“k”, once',
    ])
  })

  it('says what is wrong beside the pattern while one types, and draws again after', async () => {
    const { Demo } = demo
    render(<Demo />)
    const field = screen.getByRole('textbox')
    await userEvent.clear(field)
    expect(boxes()).toEqual(['nothing'])
    await userEvent.type(field, 'a(b')
    expect(said()).toBe('This group has no closing bracket, at character 2.')
    expect(document.querySelector('mark')?.textContent).toBe('(b')
    expect(screen.queryByRole('list')).toBeNull()
    await userEvent.type(field, ')')
    expect(said()).toBe('')
    expect(outline()).toEqual(['“a”', 'group 1', '  “b”'])
    await userEvent.click(screen.getByRole('radio', { name: 'version' }))
    expect(outline()[1]).toBe('“v”, optional')
  })

  it('asks the browser about what it cannot know itself, but not on a server', () => {
    const page = <RegexView label="Property" pattern="\p{Nonsense}" flags="u" />
    expect(renderToString(page)).toContain('a character that is Nonsense')
    render(page)
    expect(said()).toMatch(/^This browser does not accept the pattern: .+\.$/)
    expect(boxes()).toEqual([])
  })

  it('takes the flags of a RegExp or its own, and says what they do', () => {
    const { rerender } = render(<RegexView label="Flags" pattern={/a/gi} className="mine" />)
    expect(document.querySelector('code')?.textContent).toBe('/a/gi')
    expect(screen.getByText('finds every match, upper and lower case are the same')).toBeTruthy()
    expect(screen.getByRole('figure').className).toBe('dz-picture dz-regex mine')
    rerender(<RegexView label="Flags" pattern={/a/gi} flags="" />)
    expect(document.querySelector('code')?.textContent).toBe('/a/')
    rerender(<RegexView label="Flags" pattern="a" flags="gx" />)
    expect(said()).toBe('These flags do not exist, or do not go together.')
    rerender(<RegexView label="Flags" pattern={/(?:)/} />)
    expect(boxes()).toEqual(['nothing'])
  })

  it('uses the words of the page', () => {
    render(
      <RegexView
        label="Tysk"
        pattern="a?|b"
        labels={{ optional: 'kann fehlen', way: (n) => `Weg ${n}` }}
      />,
    )
    expect(outline()).toEqual(['Weg 1', '  “a”, kann fehlen', 'Weg 2', '  “b”'])
  })

  it('stays quick with a long pattern, fifty groups inside each other, and one too long to draw', () => {
    const start = performance.now()
    const { rerender } = render(<RegexView label="Long" pattern={'a.'.repeat(250)} />)
    expect(boxes()).toHaveLength(500)
    rerender(<RegexView label="Long" pattern={`${'('.repeat(50)}a${')*'.repeat(50)}`} />)
    expect(outline()).toHaveLength(51)
    rerender(<RegexView label="Long" pattern={'('.repeat(100_000)} />)
    expect(said()).toBe('Too long to draw. There is room for 2000 characters.')
    expect(performance.now() - start).toBeLessThan(3000)
  })
})
