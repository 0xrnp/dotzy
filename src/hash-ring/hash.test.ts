import { describe, expect, it } from 'vitest'
import { placeOf } from './hash'

describe('placeOf', () => {
  it('never changes, because published lessons depend on it', () => {
    expect(
      ['', 'A', 'tea', 'node 1', 'node 2', 'ключ'].map((name) => placeOf(name).toFixed(3)),
    ).toMatchInlineSnapshot(`
      [
        "240.812",
        "108.504",
        "327.626",
        "59.256",
        "27.485",
        "266.992",
      ]
    `)
  })

  it('stays on the ring', () => {
    for (let i = 0; i < 5000; i++) {
      const place = placeOf(`key ${i}`)
      expect(place >= 0 && place < 360).toBe(true)
    }
  })

  it('spreads names that look alike over the whole ring', () => {
    const parts = Array.from({ length: 12 }, () => 0)
    for (let i = 0; i < 6000; i++) {
      const part = Math.floor(placeOf(`node ${i}`) / 30)
      parts[part] = (parts[part] ?? 0) + 1
    }
    for (const count of parts) expect(Math.abs(count - 500)).toBeLessThan(100)
  })
})
