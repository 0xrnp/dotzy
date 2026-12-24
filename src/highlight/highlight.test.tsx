import { describe, expect, it } from 'vitest'
import { highlightCode } from '.'

const LANGUAGES = 'ts tsx js json css html go rust python sql bash yaml diff unknown'.split(' ')
const joined = (code: string, language: string) =>
  highlightCode(code, language)
    .map((token) => token.text)
    .join('')
const kindOf = (code: string, language: string, text: string) =>
  highlightCode(code, language).find((token) => token.text.includes(text))?.kind

const BROKEN = [
  '',
  '\n\n',
  '"',
  "'",
  '`${',
  '/*',
  '<!--',
  '<div a="',
  '<script>let a =',
  'r#"abc',
  '"""doc',
  "cat <<'EOF'\nit's",
  '}}}}]]]',
  '/[/',
  'a\r\nb\r\n',
  '\u0000\ud800 é 😀 x',
  'key: "open\n  - [',
]

/** A small seeded generator, so a failure can be repeated. */
function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}

const PARTS = [
  ...`"'\`\\/*#<>!-{}()[]:;=$\n\t .`,
  'if',
  'Name',
  '42',
  '//',
  '*/',
  '<!--',
  '"""',
  '<<EOF',
  '</script>',
  '<style',
  '😀',
]

describe('highlightCode', () => {
  it.each(LANGUAGES)('gives back the input exactly in %s, however broken', (language) => {
    const next = random(7)
    const inputs = [...BROKEN]
    for (let i = 0; i < 300; i++) {
      let text = ''
      for (let n = Math.floor(next() * 60); n > 0; n--)
        text += PARTS[Math.floor(next() * PARTS.length)]
      inputs.push(text)
    }
    for (const input of inputs) expect(joined(input, language)).toBe(input)
  })

  it('stays quick on long broken input', () => {
    const start = performance.now()
    for (const language of LANGUAGES) highlightCode('\'"/*(<a `$ '.repeat(2000), language)
    expect(performance.now() - start).toBeLessThan(5000)
  })

  it('tells words, strings, comments and numbers apart', () => {
    const code = "const total = add(1, 'two') // three"
    expect(kindOf(code, 'ts', 'const')).toBe('keyword')
    expect(kindOf(code, 'ts', 'add')).toBe('function')
    expect(kindOf(code, 'ts', "'two'")).toBe('string')
    expect(kindOf(code, 'ts', '1')).toBe('number')
    expect(kindOf(code, 'ts', '// three')).toBe('comment')
    expect(kindOf('SELECT id FROM t -- x', 'SQL', 'SELECT')).toBe('keyword')
    expect(kindOf('{"a": "b"}', 'json', '"a"')).toBe('type')
    expect(kindOf('name: web # one', 'yaml', 'name')).toBe('type')
    expect(kindOf('<a href="/x">hi</a>', 'html', '"/x"')).toBe('string')
    expect(kindOf('git commit -m "x"', 'bash', 'git')).toBe('function')
    expect(kindOf("fn f<'a>(x: &'a str)", 'rust', "'a")).toBe('type')
    expect(kindOf('def f():\n    """doc"""', 'python', '"""doc"""')).toBe('string')
    expect(kindOf('.a:hover { color: #fff }', 'css', 'color')).toBe('type')
  })

  it.each([
    ['tsx', "<p>don't stop, it isn't done</p>"],
    ['tsx', '<a>https://example.com</a>'],
    ['yaml', "note: it's what they're given"],
    ['bash', 'echo $# issue#4 a#b'],
    ['html', "<p>it's fine</p>"],
  ])('does not turn ordinary %s text into a string or comment', (language, code) => {
    const kinds = highlightCode(code, language).map((token) => token.kind)
    expect(kinds).not.toContain('string')
    expect(kinds).not.toContain('comment')
  })

  it('knows a pattern from a division', () => {
    expect(kindOf("s.replace(/'/g, x)", 'ts', "/'/g")).toBe('string')
    expect(highlightCode('a / b / c', 'ts').map((t) => t.kind)).not.toContain('string')
  })

  it('leaves unknown languages plain', () => {
    expect(highlightCode('if x', 'cobol')).toEqual([{ text: 'if x', kind: 'plain' }])
    expect(highlightCode('if x', 'constructor')).toEqual([{ text: 'if x', kind: 'plain' }])
    expect(highlightCode('')).toEqual([])
  })
})
