import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Terminal } from '.'
import { PLAIN, parseAnsi } from './ansi'

const E = '\u001b'
const text = (line: string) =>
  parseAnsi(line)
    .pieces.map((piece) => piece.text)
    .join('')

describe('parseAnsi', () => {
  it('splits a line into styled text', () => {
    expect(parseAnsi(`${E}[1;31mFAIL${E}[0m a.ts ${E}[90m(2 ms)${E}[39m`).pieces).toEqual([
      { text: 'FAIL', style: { bold: true, color: 'red' } },
      { text: ' a.ts ', style: {} },
      { text: '(2 ms)', style: { color: 'gray' } },
    ])
  })

  it('carries a style over to the next line', () => {
    const { style } = parseAnsi(`${E}[33mone`)
    expect(parseAnsi('two', style).pieces[0]?.style.color).toBe('yellow')
  })

  it('takes the basic colours in every form, and no colour for the rest', () => {
    const color = (codes: string) => parseAnsi(`${E}[${codes}mx`).pieces[0]?.style.color
    expect(['31', '91', '38;5;1', '38;5;9', '38:5:1'].map(color)).toEqual(Array(5).fill('red'))
    expect(color('31;38;5;200')).toBeUndefined()
    expect(color('38;2;1;2;31')).toBeUndefined()
    // The codes after a colour in three parts still count.
    expect(parseAnsi(`${E}[38;5;200;4mx`).pieces[0]?.style.underline).toBe(true)
  })

  it('drops what it does not know, and only that', () => {
    expect(text(`a${E}[2Kb${E}[?25lc${E}(Bd${E}7e\u0007f\u0008g`)).toBe('abcdefg')
    expect(parseAnsi(`${E}[73mx`).pieces).toEqual([{ text: 'x', style: {} }])
    expect(text(`${E}]8;;https://example.com${E}\\link${E}]8;;\u0007 end`)).toBe('link end')
  })

  it('loses nothing but the sequence when one was cut short', () => {
    expect(text(`one${E}`)).toBe('one')
    expect(text(`one${E}[`)).toBe('one')
    expect(text(`one${E}[31`)).toBe('one')
    expect(text(`${E}[31${E}[32mtwo`)).toBe('two')
    expect(text(`${E}]0;title without an end`)).toBe('0;title without an end')
  })

  it('writes over the line after a carriage return', () => {
    expect(text('10%\r50%\r100%')).toBe('100%')
    expect(text('windows line\r')).toBe('windows line')
  })

  it('gets through a hostile line quickly', () => {
    const started = performance.now()
    parseAnsi(`${E}]`.repeat(200_000))
    parseAnsi(`${E}[${'1;'.repeat(200_000)}`)
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('keeps the same style when nothing changes it', () => {
    expect(parseAnsi('plain').style).toBe(PLAIN)
  })
})

describe('Terminal', () => {
  const shown = () => [...document.querySelectorAll('.dz-terminal-line')].map((l) => l.textContent)

  it('shows output as text, with its state in words', () => {
    render(<Terminal label="build" text={'<b>one</b>\ntwo\n'} state="failed" />)
    expect(screen.getByRole('region', { name: 'build' })).toBeTruthy()
    expect(shown()).toEqual(['<b>one</b>', 'two'])
    expect(screen.getAllByRole('status')[0]?.textContent).toBe('failed')
  })

  it('keeps the last lines and says how many it let go', () => {
    const lines = Array.from({ length: 130 }, (_, i) => `line ${i}`)
    const { rerender } = render(<Terminal label="build" lines={lines} limit={100} />)
    expect(shown()).toHaveLength(100)
    expect(shown()[0]).toBe('line 30')
    expect(screen.getByText('30 earlier lines are not shown')).toBeTruthy()
    rerender(<Terminal label="build" lines={[...lines, 'last']} limit={100} />)
    expect(shown()).toHaveLength(100)
    expect(shown().at(-1)).toBe('last')
  })

  it('leaves the lines it has alone when more arrive', () => {
    const lines = [`${E}[31mred`, 'still red']
    const { rerender } = render(<Terminal label="build" lines={lines} />)
    const first = document.querySelector('.dz-terminal-line')
    rerender(<Terminal label="build" lines={[...lines, `${E}[0mplain`]} />)
    expect(document.querySelector('.dz-terminal-line')).toBe(first)
    expect(screen.getByText('still red').dataset.color).toBe('red')
    expect(screen.getByText('plain').dataset.color).toBeUndefined()
  })

  it('copies everything, without the colours', async () => {
    const user = userEvent.setup()
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    render(<Terminal label="build" lines={[`${E}[31mred${E}[0m one`, 'two']} limit={1} />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    expect(write).toHaveBeenCalledWith('red one\ntwo')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy())
  })
})
