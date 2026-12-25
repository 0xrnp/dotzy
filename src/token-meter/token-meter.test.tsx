import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TokenMeter } from '.'

const parts = (answer: number) => [
  { id: 'files', label: 'Files', tokens: 60_000, note: '3 files' },
  { id: 'answer', label: 'Answer', tokens: answer },
]
const meter = () => screen.getByRole('meter', { name: 'Context' })
const said = () => meter().getAttribute('aria-valuetext')
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent)

describe('TokenMeter', () => {
  it('says how full it is, with what, and what uses the most', () => {
    render(<TokenMeter parts={parts(1500)} limit={200_000} locale="en-GB" />)
    expect(said()).toBe('62K of 200K, 31%. Files uses the most')
    expect(meter().getAttribute('aria-valuenow')).toBe('61500')
    expect(rows()).toEqual(['Files 3 files uses most60,00030%', 'Answer1,500<1%', 'Free138,50069%'])
  })

  it('warns in words near the limit and over it, and says each once', () => {
    const { rerender } = render(<TokenMeter parts={parts(0)} limit={100_000} />)
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    rerender(<TokenMeter parts={parts(20_000)} limit={100_000} />)
    expect(status.textContent).toBe('Nearly full')
    expect(rows().at(-1)).toContain('Nearly full')
    rerender(<TokenMeter parts={parts(52_000)} limit={100_000} />)
    expect(status.textContent).toBe('12K over the limit')
    expect(said()).toMatch(/^12K over the limit\. 112K of 100K, 112%/)
    rerender(<TokenMeter parts={parts(53_000)} limit={100_000} />)
    expect(status.textContent).toBe('12K over the limit')
    expect(said()).toMatch(/^13K over/)
  })

  it('never says that it is full before it is', () => {
    render(<TokenMeter parts={parts(39_900)} limit={100_000} />)
    expect(said()).toContain('99%')
  })

  it('stands numbers that are none, a repeated id and no parts at all', () => {
    const odd = [
      { id: 'a', label: 'A', tokens: Number.NaN },
      { id: 'a', label: 'B', tokens: -5 },
      { id: 'c', label: 'C', tokens: Number.POSITIVE_INFINITY },
    ]
    const { rerender } = render(<TokenMeter parts={odd} limit={1000} />)
    expect(said()).toBe('0 of 1K, 0%')
    expect(rows()).toHaveLength(4)
    rerender(<TokenMeter parts={[]} limit={1000} />)
    expect(screen.queryByRole('list')).toBeNull()
  })

  it.each([0, Number.NaN])('counts without a limit when it is %s', (limit) => {
    render(<TokenMeter parts={parts(20_000)} limit={limit} />)
    expect(said()).toBe('80K tokens. Files uses the most')
    expect(within(screen.getByRole('list')).queryByText('Free')).toBeNull()
  })

  it('shows characters that hide or turn the name of a part around', () => {
    const part = { id: 'a', label: 'Fi\u202Eles', note: '3\u200B0 files', tokens: 5 }
    render(<TokenMeter parts={[part]} limit={10} />)
    expect(rows()[0]).toContain('Fi\\u202Eles 3\\u200B0 files')
    expect(said()).toContain('Fi\\u202Eles uses the most')
  })

  it('says that more is on its way, but not around its warning', () => {
    const { rerender } = render(<TokenMeter parts={parts(0)} limit={100_000} busy />)
    expect(meter().getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('status').closest('[role=meter]')).toBeNull()
    rerender(<TokenMeter parts={parts(0)} limit={100_000} />)
    expect(meter().getAttribute('aria-busy')).toBeNull()
  })
})
