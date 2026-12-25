import { act, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Dotwork } from '../look/provider'
import { DotClock, DotDisplay } from '.'
import { compose, fitSize, plan, widthOf } from './display'
import { HEIGHT, hasSign, wrap, write } from './font'

const picture = (text: string) => {
  const { columns, lit } = write(text)
  return Array.from({ length: HEIGHT }, (_, y) =>
    [...lit.slice(y * columns, (y + 1) * columns)].map((on) => (on ? '#' : '.')).join(''),
  )
}

afterEach(stop)

/** What a display shows, as rows of `#` and `.`. */
function reader(columns: number) {
  const dots = fakeCanvases()
  return () => {
    const found = dots(document.querySelector('canvas'), columns).map(({ ink }) => ink > 0.35)
    return rowsOf(found, columns)
  }
}
const rowsOf = (lit: readonly boolean[], columns: number) =>
  Array.from({ length: lit.length / columns }, (_, y) =>
    lit
      .slice(y * columns, (y + 1) * columns)
      .map((on) => (on ? '#' : '.'))
      .join(''),
  )
const written = (text: string, columns: number) =>
  rowsOf(
    [...compose(plan(text, columns, true))].map((on) => on === 1),
    columns,
  )

describe('the font', () => {
  it('has every sign of a keyboard, no two of them alike', () => {
    const signs = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))
    expect(signs.filter((sign) => !hasSign(sign))).toEqual([])
    const pictures = signs.map((sign) => `${sign.trim() ? '' : 'space'}${picture(sign).join('\n')}`)
    expect(new Set(pictures).size).toBe(signs.length)
  })

  it('gives every row of a sign the same width, and every digit the same as the next', () => {
    for (let i = 33; i < 127; i++) {
      const widths = new Set(picture(String.fromCharCode(i)).map((row) => row.length))
      expect(widths.size).toBe(1)
    }
    expect(new Set([...'0123456789\u2007'].map((sign) => write(sign).columns))).toEqual(
      new Set([5]),
    )
  })

  it('puts marks over small letters, and shows a box for what it does not know', () => {
    expect(picture('\u00e9').slice(2)).toEqual(picture('e').slice(2))
    expect(picture('\u00e9')[0]).toContain('#')
    expect(picture('\u00c9')).toEqual(picture('E'))
    expect(picture('\u0928')).toEqual(picture('\u5b57'))
  })

  it('writes a letter and its mark as one sign, also when they are two', () => {
    const two = 'cafe\u0301'
    expect(two).toHaveLength(5)
    expect(picture(two)).toEqual(picture('caf\u00e9'))
    expect(wrap(`${two} ${two}`, widthOf('cafe'))).toEqual(['caf\u00e9', 'caf\u00e9'])
  })

  it('breaks lines between words, and a word only when nothing else helps', () => {
    expect(wrap('red  green blue', widthOf('green') + 4)).toEqual(['red', 'green', 'blue'])
    expect(wrap('incomprehensible', 40).join('')).toBe('incomprehensible')
  })
})

describe('plan', () => {
  it('lets a long text run past, or gives it more lines when it may not', () => {
    const text = 'the last tram leaves at midnight'
    expect(plan(text, 60, true)).toMatchObject({ runs: true, rows: 9, lines: [text] })
    const still = plan(text, 60, false)
    expect(still.runs).toBe(false)
    expect(still.lines.join(' ')).toBe(text)
    expect(still.rows).toBe(still.lines.length * 9)
    expect(plan('short', 60, true)).toMatchObject({ runs: false, lines: ['short'] })
  })

  it('moves the dots closer together before it cuts a word in two', () => {
    const width = 300
    const size = fitSize('Gate 14 boarding', 8, width, false)
    expect(size).toBeLessThan(8)
    expect(plan('Gate 14 boarding', Math.floor(width / size), false).lines).toContain('boarding')
    expect(fitSize('Gate 14 boarding', 8, width, true)).toBe(8)
  })
})

describe('DotDisplay', () => {
  it('is real text, once', () => {
    render(
      <h2>
        <DotDisplay className="mine">Gate 14</DotDisplay>
      </h2>,
    )
    expect(screen.getByRole('heading', { name: 'Gate 14' })).toBeTruthy()
    expect(document.querySelector('.dw-dot-display.mine canvas')).toBeTruthy()
  })

  it('writes its text in dots, and another text after it', async () => {
    vi.useFakeTimers()
    sizeOf(600)
    const columns = widthOf('Gate 14')
    const read = reader(columns)
    const { rerender } = render(<DotDisplay>Gate 14</DotDisplay>)
    await pass(3)
    expect(read()).toEqual(written('Gate 14', columns))
    rerender(<DotDisplay>Gate 27</DotDisplay>)
    await pass(3)
    expect(read()).toEqual(written('Gate 27', columns))
  })

  it('runs a long text past, and goes on where it was when a number in it changes', async () => {
    vi.useFakeTimers()
    sizeOf(240)
    const read = reader(40)
    const text = (minutes: number) => `The next tram leaves in ${minutes} minutes`
    const { rerender } = render(<DotDisplay>{text(12)}</DotDisplay>)
    await pass(1.5)
    const start = read()
    expect(start).toEqual(written(text(12), 40))
    for (let minutes = 11; minutes > 5; minutes--) {
      rerender(<DotDisplay>{text(minutes)}</DotDisplay>)
      await pass(1)
    }
    const later = read()
    expect(later).not.toEqual(written(text(6), 40))
    // Another text begins at its beginning.
    rerender(<DotDisplay>All trams have stopped for tonight</DotDisplay>)
    await pass(1.5)
    expect(read()).toEqual(written('All trams have stopped for tonight', 40))
  })

  it('holds a long text for as long as someone points at it', async () => {
    vi.useFakeTimers()
    sizeOf(240)
    const read = reader(40)
    render(<DotDisplay>The next tram leaves in 12 minutes</DotDisplay>)
    await pass(4)
    const box = document.querySelector('.dw-dot-display-box') ?? document.body
    fireEvent.pointerEnter(box)
    await pass(0.2)
    const held = read()
    await pass(2)
    expect(read()).toEqual(held)
    fireEvent.pointerLeave(box)
    await pass(1)
    expect(read()).not.toEqual(held)
  })

  it('shows its dots without scripts too', () => {
    const html = renderToString(<DotDisplay>i</DotDisplay>)
    expect(html).toContain('<path d="M1.5 1.5h0M1.5 3.5h0')
    expect(html).not.toContain('<canvas')
  })
})

describe('DotClock', () => {
  it('says the time in its zone, and is not announced', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 18, 19, 7) })
    render(<DotClock timeZone="Asia/Kolkata" seconds hour12={false} />)
    const clock = screen.getByRole('time')
    expect(clock.getAttribute('datetime')).toBe('23:49')
    expect(clock.textContent).toBe('23:49')
    expect(document.querySelector('[aria-live], [role=status], [role=timer]')).toBeNull()
    act(() => vi.advanceTimersByTime(53_000))
    expect(clock.textContent).toBe('23:50')
  })

  it('gets smaller until all of it can be seen, and never runs past', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 18, 19, 7) })
    sizeOf(240)
    const columns = widthOf('00:00:00 PM')
    const read = reader(columns)
    render(<DotClock timeZone="UTC" seconds hour12 />)
    await pass(5.4)
    expect(document.querySelector('canvas')?.style.width).toMatch(/^2[23]\d(\.\d+)?px$/)
    expect(read()).toEqual(written('\u20076:19:12 PM', columns))
    await pass(20)
    expect(read()).toEqual(written('\u20076:19:32 PM', columns))
  })

  it.each(['Mars/Base', ''])('shows the time of the visitor when there is no zone "%s"', (zone) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 18, 19, 7) })
    expect(() => renderToString(<DotClock timeZone={zone} />)).not.toThrow()
    const { rerender } = render(<DotClock timeZone={zone} />)
    const shown = screen.getByRole('time').textContent
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain(`"${zone}"`)
    rerender(<DotClock />)
    expect(screen.getByRole('time').textContent).toBe(shown)
  })

  it('has AM and PM where the page or the visitor writes them, unless it is told', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 18, 19, 7) })
    const said = (locale: string, hour12?: boolean) => {
      const { container, unmount } = render(
        <Dotwork locale={locale}>
          <DotClock timeZone="Asia/Kolkata" hour12={hour12} />
        </Dotwork>,
      )
      const { textContent, dateTime } = container.querySelector('time') ?? {}
      const width = container.querySelector<HTMLElement>('.dw-dot-display-panel')?.style
      const dots = width?.getPropertyValue('--dw-dot-width')
      unmount()
      return { text: textContent?.replaceAll('\u202f', ' '), dateTime, dots }
    }
    const [british, american] = [said('en-GB'), said('en-US')]
    expect(british).toMatchObject({ text: '23:49', dateTime: '23:49' })
    expect(american).toMatchObject({ text: '11:49 PM', dateTime: '23:49' })
    expect(american.dots).not.toBe(british.dots)
    expect(said('en-US', false).text).toBe('23:49')
    expect(said('hi-IN').dots).toBe(american.dots)
  })

  it('has no time in the HTML of a server, and gets one without a complaint', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const box = document.createElement('div')
    document.body.append(box)
    box.innerHTML = renderToString(<DotClock hour12 />)
    expect(box.textContent).toBe('')
    expect(box.querySelector('time')?.hasAttribute('datetime')).toBe(false)
    const root = await act(async () => hydrateRoot(box, <DotClock hour12 />))
    expect(box.textContent).toMatch(/^\d+:\d\d\s[ap]m$/i)
    expect(error).not.toHaveBeenCalled()
    act(() => root.unmount())
    box.remove()
    error.mockRestore()
  })
})
