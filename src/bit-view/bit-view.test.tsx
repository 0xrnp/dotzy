import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import { Dotzy } from '../look/provider'
import { Player } from '../player'
import { type BitFrame, type BitValues, BitView, type BitViewProps } from '.'

const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const said = () => screen.getByRole('status').textContent
const meaning = (word: string) =>
  screen.getByText(word, { selector: 'dt' }).nextElementSibling?.textContent
const rows = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent))
const masked: Pick<BitViewProps, 'inputs' | 'results' | 'defaultValues'> = {
  inputs: [{ id: 'flags' }, { id: 'mask' }],
  results: [{ id: 'both', op: 'AND', from: ['flags', 'mask'] }],
  defaultValues: { flags: 0b1100, mask: 0b0110 },
}

afterEach(() => vi.restoreAllMocks())

function Page() {
  const [values, setValues] = useState<BitValues>({ number: Number.POSITIVE_INFINITY })
  return <BitView label="Mine" kind="float" values={values} onValuesChange={setValues} />
}

describe('BitView', () => {
  it('has a button for each bit that says its place, its worth and if it is on', async () => {
    const onValuesChange = vi.fn()
    render(<BitView label="A byte" defaultValues={{ number: 5 }} onValuesChange={onValuesChange} />)
    const group = screen.getByRole('group', { name: 'A byte' })
    expect(within(group).getAllByRole('button')).toHaveLength(8)
    const top = screen.getByRole('button', { name: 'bit 7, worth 128' })
    expect(top.getAttribute('aria-pressed')).toBe('false')
    await userEvent.click(top)
    expect(top.getAttribute('aria-pressed')).toBe('true')
    expect(onValuesChange.mock.lastCall).toEqual([{ number: 133 }])
    expect(said()).toBe('133')
    expect([meaning('decimal'), meaning('hex'), meaning('binary')]).toEqual([
      '128 + 4 + 1 = 133',
      '0x85',
      '1000 0101',
    ])
  })

  it('is one Tab stop, and arrow keys go along the bits', async () => {
    render(<BitView label="A byte" />)
    await userEvent.tab()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('bit 7, worth 128')
    await userEvent.keyboard('{ArrowRight}{ArrowRight} ')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('bit 5, worth 32')
    expect(said()).toBe('32')
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('bit 7, worth 128')
    await userEvent.tab()
    expect(document.activeElement).toBe(document.body)
  })

  it('counts the top bit of a signed number as less than nothing', async () => {
    render(<BitView label="Signed" kind="signed" defaultValues={{ number: -5 }} />)
    expect(meaning('decimal')).toBe('-128 + 64 + 32 + 16 + 8 + 2 + 1 = -5')
    await press('bit 7, worth -128')
    expect(said()).toBe('123')
  })

  it('tells the fields of a float apart in words, and what they make together', async () => {
    render(<BitView label="Float" kind="float" bits={8} defaultValues={{ number: -6.25 }} />)
    expect(screen.getAllByRole('button')).toHaveLength(32)
    expect(
      ['sign', 'exponent', 'fraction', 'together', 'decimal', 'hex'].map((word) => meaning(word)),
    ).toEqual(['-1', '129 - 127 = 2', '1.5625', '-1 × 1.5625 × 22', '-6.25', '0xC0C80000'])
    await press('sign, bit 31')
    expect(said()).toBe('6.25')
    await press('fraction, bit 22, worth 1/2')
    await press('exponent, bit 23, worth 1')
    expect(said()).toBe('2.125')
  })

  it('writes the edges of floats', () => {
    const show = (number: number) => {
      const { unmount } = render(<BitView label="Float" kind="float" defaultValues={{ number }} />)
      const text = [meaning('exponent'), meaning('decimal')]
      unmount()
      return text
    }
    expect(show(Number.POSITIVE_INFINITY)).toEqual(['255', '∞'])
    expect(show(Number.NaN)).toEqual(['255', 'not a number'])
    expect(show(0)).toEqual(['1 - 127 = -126', '0'])
    expect(show(3.4028234663852886e38)[1]).toContain('E38')
  })

  it('works out a mask from its rows, and lights where a 1 gets through', async () => {
    const show = vi.spyOn(Wire.prototype, 'show')
    render(<BitView label="Mask" {...masked} />)
    // Eight from the flags to the mask, and eight on to the result.
    const signals = show.mock.calls.map(([signal]) => (signal === 'lit' ? 1 : 0)).join('')
    expect(signals).toBe('0000110000000100')
    expect(rows()).toEqual([
      ['flags', '12', '0x0C', '0000 1100'],
      ['mask', '6', '0x06', '0000 0110'],
      ['bothflags AND mask', '4', '0x04', '0000 0100'],
    ])
    const mask = screen.getByRole('group', { name: 'mask' })
    await userEvent.click(within(mask).getByRole('button', { name: 'bit 3, worth 8' }))
    expect(said()).toBe('both: 12')
    expect(screen.queryByRole('group', { name: 'both' })).toBeNull()
  })

  it('chains results, shifts, and says when a sum does not fit', () => {
    render(
      <BitView
        label="Chain"
        inputs={[{ id: 'a' }, { id: 'b' }]}
        results={[
          { id: 'sum', op: '+', from: ['a', 'b'] },
          { id: 'half', op: '>>', from: ['sum'] },
          { id: 'none', op: 'NOT', from: ['half'] },
        ]}
        defaultValues={{ a: 200, b: 100 }}
      />,
    )
    expect(rows().map(([name, decimal]) => [name, decimal])).toEqual([
      ['a', '200'],
      ['b', '100'],
      ['suma + b', '44does not fit'],
      ['halfsum >> 1', '22'],
      ['noneNOT half', '233'],
    ])
  })

  it('leaves the numbers to the page, also what is no number', async () => {
    const { unmount } = render(<Page />)
    await userEvent.click(screen.getByRole('button', { name: /^fraction, bit 0,/ }))
    // Many patterns are no number. The page only knows NaN, and the bits stay as they are.
    expect(meaning('hex')).toBe('0x7F800001')
    unmount()
    const { rerender } = render(<BitView label="Fixed" values={{ number: 1 }} />)
    await press('bit 7, worth 128')
    expect(said()).toBe('1')
    rerender(<BitView label="Fixed" values={{ number: 3 }} />)
    expect(said()).toBe('3')
  })

  it('plays frames without buttons, and says which bits a step is about', async () => {
    const frames: BitFrame[] = [
      { caption: 'Five.', values: { number: 5 } },
      { caption: 'Top.', values: { number: -128 }, marks: { active: [7], muted: [0, 1] } },
    ]
    const view = (more: Partial<BitViewProps> = {}) => (
      <Player label="Story" frames={frames}>
        <BitView
          label="Signed"
          kind="signed"
          frames={frames}
          markLabels={{ active: 'counts' }}
          {...more}
        />
      </Player>
    )
    const { rerender } = render(view())
    expect(screen.queryByRole('button', { name: /^bit/ })).toBeNull()
    await press('Step forward')
    expect(meaning('decimal')).toBe('-128 = -128')
    expect(screen.getByText('counts: bit 7; ruled out: bit 1, bit 0')).toBeTruthy()
    rerender(view({ describe: ({ caption }) => `Now: ${caption}` }))
    expect(screen.getByText('Now: Top.')).toBeTruthy()
  })

  it('writes numbers as the page does, and takes its words', () => {
    render(
      <Dotzy locale="de-DE">
        <BitView
          label="Zahl"
          bits={16}
          defaultValues={{ number: 40000 }}
          labels={{ bit: (place) => `Bit ${place}`, worth: (worth) => `zählt ${worth}` }}
        />
      </Dotzy>,
    )
    expect(meaning('decimal')).toBe('40.000')
    expect(screen.getByRole('button', { name: 'Bit 15, zählt 32.768' })).toBeTruthy()
  })

  it('leaves out what cannot be, and says why', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { rerender } = render(
      <BitView
        label="Broken"
        inputs={[{ id: 'a' }]}
        results={[
          { id: 'x', op: 'AND', from: ['a', 'later'] },
          { id: 'later', op: 'NOT', from: ['a'] },
          { id: 'far', op: '<<', from: ['a'], by: Number.NaN },
        ]}
        defaultValues={{ a: 300, z: 1 }}
      />,
    )
    expect(rows().map(([name, decimal]) => [name, decimal])).toEqual([
      ['a', '44'],
      ['laterNOT a', '211'],
      ['fara << 0', '44'],
    ])
    rerender(
      <BitView
        label="Broken"
        inputs={[{ id: 'a' }]}
        frames={[{ caption: '', values: { a: 0.5 }, marks: { active: [8] } }]}
      />,
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'BitView: `AND` of "x" needs 2 of the rows above it.',
      'BitView: in `defaultValues`, input "z" does not exist.',
      'BitView: in `defaultValues`, 300 for "a" does not fit in 8 bits.',
      'BitView: frame 0: in `values`, 0.5 for "a" is not a whole number.',
      'BitView: frame 0: in `marks`, there is no place 8.',
    ])
    rerender(<BitView label="Nothing" inputs={[]} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})

it('keeps every bit of a pattern that is no number', async () => {
  render(
    <BitView label="Float" kind="float" defaultValues={{ number: Number.POSITIVE_INFINITY }} />,
  )
  const last = screen.getAllByRole('button')[31] as HTMLElement
  await userEvent.click(last)
  expect(meaning('hex')).toBe('0x7F800001')
  await userEvent.click(last)
  expect(meaning('hex')).toBe('0x7F800000')
})
