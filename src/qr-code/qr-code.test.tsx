import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Dotzy } from '../look/provider'
import { QRCode } from '.'
import { CORNER, codeOf, DARK, LIGHT, pathsOf } from './code'

const ADDRESS = 'https://dotzy.0xrnp.in'
afterEach(stop)

describe('working out a code', () => {
  it('has the three corners that a scanner looks for, and none in the fourth', () => {
    const code = codeOf(ADDRESS, 'medium')
    if (!code) throw new Error('There is no code.')
    const at = (x: number, y: number) => code.modules[y * code.size + x]
    const end = code.size - 1
    expect([at(0, 0), at(end, 0), at(0, end)]).toEqual([CORNER, CORNER, CORNER])
    expect(at(1, 1)).toBe(LIGHT)
    expect(at(end, end)).not.toBe(CORNER)
    // The fixed dark module beside the lower left corner is in every code.
    expect(at(8, code.size - 8)).toBe(DARK)
  })

  it('gets finer for more text and for more correction', () => {
    const size = (text: string, level: 'low' | 'high') => codeOf(text, level)?.size ?? 0
    expect(size(ADDRESS.repeat(5), 'low')).toBeGreaterThan(size(ADDRESS, 'low'))
    expect(size(ADDRESS, 'high')).toBeGreaterThan(size(ADDRESS, 'low'))
  })

  it('says so when the text is too long, also when it is far too long', () => {
    expect(codeOf('a'.repeat(2331), 'medium')).not.toBeNull()
    expect(codeOf('a'.repeat(2332), 'medium')).toBeNull()
    expect(codeOf('a'.repeat(10_000_000), 'low')).toBeNull()
  })

  it('takes any text, also half of an emoji', () => {
    expect(codeOf('ଓଡ଼ିଆ 🌕', 'medium')).not.toBeNull()
    expect(codeOf('🌕'.slice(0, 1), 'medium')).not.toBeNull()
  })

  it('leaves the empty edge that scanners need', () => {
    const code = codeOf(ADDRESS, 'medium')
    if (!code) throw new Error('There is no code.')
    const { corners, dots } = pathsOf(code)
    const places = [...`${corners}${dots}`.matchAll(/M([\d.]+) ([\d.]+)/g)].flatMap((found) => [
      Number(found[1]),
      Number(found[2]),
    ])
    expect(Math.min(...places)).toBe(4)
    expect(Math.max(...places)).toBeLessThan(code.size + 4)
  })
})

describe('QRCode', () => {
  it('is a picture with a name', () => {
    render(<QRCode value={ADDRESS} label="Opens the website" className="mine" data-x="1" />)
    const picture = screen.getByRole('img', { name: 'Opens the website' })
    expect(picture.className).toBe('dz-qr-code mine')
    expect(picture.dataset.x).toBe('1')
  })

  it('is there in the HTML of a server, for pages without scripts', () => {
    const html = renderToString(<QRCode value={ADDRESS} label="Opens the website" />)
    expect(html).toContain('<path')
    expect(html).not.toContain('<canvas')
  })

  it('keeps the plain code where the browser cannot draw', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    render(<QRCode value={ADDRESS} label="Opens the website" />)
    const picture = screen.getByRole('img')
    expect(picture.dataset.drawn).toBeUndefined()
    expect(picture.querySelector('path')).not.toBeNull()
  })

  it('draws a dot for each dark module, and the next code when the value changes', async () => {
    vi.useFakeTimers()
    const read = fakeCanvases()
    sizeOf(290)
    const page = (value: string) => (
      <Dotzy>
        <QRCode value={value} label="Opens the website" />
      </Dotzy>
    )
    const { rerender, container } = render(page(ADDRESS))
    const drawn = (value: string) => {
      const code = codeOf(value, 'medium')
      if (!code) throw new Error('There is no code.')
      const dots = read(container.querySelector('.dz-qr-code > canvas'), code.size)
      return [dots.map(({ ink }) => ink > 0.4), [...code.modules].map((one) => one !== LIGHT)]
    }
    await pass(2)
    const [first, wanted] = drawn(ADDRESS)
    expect(first).toEqual(wanted)

    const longer = `${ADDRESS}/components/qr-code`
    rerender(page(longer))
    await pass(2)
    const [second, next] = drawn(longer)
    expect(second).toEqual(next)
  })

  it('keeps the plain code where whole pixels would make it much smaller', async () => {
    vi.useFakeTimers()
    fakeCanvases()
    const page = (value: string) => (
      <Dotzy>
        <QRCode value={value} label="Opens the website" />
      </Dotzy>
    )
    sizeOf(120)
    // Whole pixels take most of the room.
    const { rerender } = render(page(ADDRESS))
    await pass(1)
    expect(screen.getByRole('img').dataset.drawn).toBe('true')
    // A finer code would lose a quarter of its size.
    rerender(page(ADDRESS.repeat(3)))
    await pass(1)
    expect(screen.getByRole('img').dataset.drawn).toBeUndefined()
    rerender(page(ADDRESS))
    await pass(1)
    expect(screen.getByRole('img').dataset.drawn).toBe('true')
  })

  it('says in words that there is nothing yet, or too much', () => {
    const { rerender } = render(<QRCode value="" label="Opens the website" />)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Nothing to scan yet')
    rerender(<QRCode value={'a'.repeat(5000)} label="Opens the website" />)
    expect(screen.getByRole('status').textContent).toBe('This is too long for a code')
    rerender(<QRCode value={ADDRESS} label="Opens the website" />)
    expect(screen.getByRole('img')).not.toBeNull()
  })
})
