import { describe, expect, it } from 'vitest'
import { exact, readable } from './visible'

describe('exact', () => {
  it('writes what cannot be seen, or turns the text around, as its number', () => {
    expect(exact('src/\u202Est.nimda/ko')).toBe('src/\\u202Est.nimda/ko')
    expect(exact('a\u200Bb\u2066c\u2069\uFEFF\u00AD')).toBe(
      'a\\u200Bb\\u2066c\\u2069\\uFEFF\\u00AD',
    )
    expect(exact('\u0000\u001B[2K\u0085\u2028\uFFF9')).toBe(
      '\\u0000\\u001B[2K\\u0085\\u2028\\uFFF9',
    )
    // Letters that carry a hidden text, and half of a character.
    expect(exact('hi\u{E0041}')).toBe('hi\\u{E0041}')
    expect(exact('a\uD83D')).toBe('a\\uD83D')
  })

  it('writes a space that is not a plain one, because it looks like one', () => {
    expect(exact('rm -rf\u00A0/ \u3000\u2800')).toBe('rm -rf\\u00A0/ \\u3000\\u2800')
  })

  it('makes no exception for emoji and for letters', () => {
    expect(exact('👩\u200D💻 می\u200Cخواهم')).toBe('👩\\u200D💻 می\\u200Cخواهم')
  })

  it('leaves tabs and line breaks, but not a return that would hide the words before it', () => {
    expect(exact('a\tb\r\nc\nd')).toBe('a\tb\r\nc\nd')
    expect(exact('safe\rrm -rf /')).toBe('safe\\u000Drm -rf /')
  })

  it('leaves what can be seen, in any language', () => {
    const text = 'naïve ਪੰਜਾਬੀ עברית العربية 日本語 🎉 → "x"'
    expect(exact(text)).toBe(text)
  })
})

describe('readable', () => {
  it.each([
    'می\u200Cخواهم',
    'क्\u200Dष और क्\u200Cष',
    '👩\u200D💻 ❤\uFE0F\u200D🔥 👩🏽\u200D🚀 1\uFE0F\u20E3',
    '🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}',
    '12\u00A0km',
  ])('leaves %s as it is', (text) => expect(readable(text)).toBe(text))

  it('shows the rest, also a mark that joins nothing', () => {
    expect(readable('ok\u202Etxt')).toBe('ok\\u202Etxt')
    expect(readable('pay\u200Cpal \u200D')).toBe('pay\\u200Cpal \\u200D')
    expect(readable('🎉\u{E0068}\u{E0069}')).toBe('🎉\\u{E0068}\\u{E0069}')
    expect(readable('🎉\uFE0F\uFE01')).toBe('🎉\uFE0F\\uFE01')
  })
})
