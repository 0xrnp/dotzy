import { describe, expect, it } from 'vitest'
import { clean, lettersOf, type Signature, type SignaturePoint, signatureToSvg } from './signature'
import { limit, MOST, reframe, Stroke, thin } from './thin'

const drawn = (...strokes: SignaturePoint[][]): Signature => ({
  kind: 'drawn',
  width: 400,
  height: 160,
  strokes,
})
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml')

describe('signatureToSvg', () => {
  it('draws strokes at the size they had, and a tap as a dot', () => {
    const svg = signatureToSvg(drawn([[10, 20]], [[30, 40], [50, 60]])) // biome-ignore format: short
    expect(svg).toContain('viewBox="0 0 400 160"')
    expect(svg).toContain('M10 20h.01')
    expect(svg).toMatch(/M30 40C[-\d. ]+ 50 60/)
    expect(svg).toContain('stroke="currentColor"')
  })

  it('makes the line of a pen as thick as it was pressed', () => {
    const svg = signatureToSvg(drawn([[0, 0, 0.1], [50, 0, 0.1], [90, 0, 1]])) // biome-ignore format: short
    const weights = [...svg.matchAll(/stroke-width="([\d.]+)"/g)].map(([, weight]) => weight)
    expect(weights).toHaveLength(2)
    expect(Number(weights[1])).toBeGreaterThan(Number(weights[0]))
  })

  it('writes a typed name as text, whatever is in it', () => {
    const name = '<script>alert("1")</script> & \u0000\ud800\'x\n y'
    const svg = signatureToSvg({ kind: 'typed', name })
    expect(svg).not.toContain('<script')
    const text = parse(svg).querySelector('text')
    expect(text?.children).toHaveLength(0)
    expect(text?.textContent).toBe('<script>alert("1")</script> & \'x y')
  })

  it('puts nothing of what somebody sent into the markup', () => {
    const bad = '"/><script>alert(1)</script>'
    const sent: unknown[] = [
      null,
      undefined,
      'text',
      {},
      { kind: 'typed', name: 7 },
      { kind: 'typed', name: '  ' },
      { kind: 'drawn', width: bad, height: 10, strokes: [[[1, 1]]] },
      { kind: 'drawn', width: 0, height: 10, strokes: [[[1, 1]]] },
      { kind: 'drawn', width: 10, height: 10, strokes: bad },
      { kind: 'drawn', width: 10, height: 10, strokes: [[[bad, 1]], [[Number.NaN, 1]], bad, []] },
    ]
    for (const value of sent) expect(signatureToSvg(value as Signature)).toBe('')
    const half = { kind: 'drawn', width: 10, height: 10, strokes: [[[1, 1, bad], [bad, 2], [3, 3]]] } // biome-ignore format: short
    expect(signatureToSvg(half as unknown as Signature)).toMatch(/M1 1C[-\d. ]+ 3 3"/)
  })

  it('makes a long name smaller, so that it fits', () => {
    expect(lettersOf('Ida').length).toBeUndefined()
    const long = lettersOf('Annamaria Wilhelmina van den Heuvel-Oosterbeek')
    expect(long.size).toBeLessThan(20)
    expect(long.length).toBe(440)
    expect(lettersOf('山田山田山田山田山田').size).toBeLessThan(lettersOf('abababababab').size)
  })
})

describe('thinning', () => {
  it('leaves out what a line does not need, and keeps corners and ends', () => {
    const line = Array.from({ length: 200 }, (_, i): SignaturePoint => [i, i < 100 ? i : 200 - i])
    expect(thin(line)).toEqual([line[0], line[100], line[199]])
    expect(thin([[4, 4]])).toEqual([[4, 4]])
    expect(thin([])).toEqual([])
  })

  it('stays near the line that was drawn', () => {
    const stroke = new Stroke()
    const circle = Array.from({ length: 900 }, (_, i) => [
      200 + 60 * Math.cos(i / 60),
      80 + 60 * Math.sin(i / 60),
    ])
    for (const [x = 0, y = 0] of circle) stroke.add(x, y)
    stroke.settle()
    expect(stroke.points.length).toBeLessThan(200)
    for (const [x, y] of stroke.points) {
      expect(Math.abs(Math.hypot(x - 200, y - 80) - 60)).toBeLessThan(0.6)
    }
  })

  it('keeps a scribble of a hundred thousand points small', () => {
    const stroke = new Stroke()
    for (let i = 0; i < 100_000; i++) {
      stroke.add(200 + 190 * Math.sin(i * 0.7), 80 + 70 * Math.cos(i * 1.1))
    }
    stroke.settle()
    expect(stroke.points.length).toBeLessThanOrEqual(MOST + 256)
    const many = limit(Array.from({ length: 40 }, () => stroke.points))
    expect(many).toHaveLength(40)
    expect(JSON.stringify(many).length).toBeLessThan(80_000)
  })

  it('keeps the proportions on a pad of another shape', () => {
    const signature = clean(drawn([[0, 0], [400, 160]])) // biome-ignore format: short
    if (signature?.kind !== 'drawn') throw new Error('not drawn')
    expect(reframe(signature, 2.5)).toBe(signature)
    expect(reframe(signature, 5)).toEqual({
      kind: 'drawn',
      width: 800,
      height: 160,
      strokes: [[[200, 0], [600, 160]]], // biome-ignore format: short
    })
    expect(reframe(signature, 1)).toMatchObject({ width: 400, height: 400, strokes: [[[0, 120], [400, 280]]] }) // biome-ignore format: short
  })
})
