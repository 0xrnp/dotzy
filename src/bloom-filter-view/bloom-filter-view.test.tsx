import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import { BloomFilterView, type BloomFilterViewProps } from '.'
import { story } from './bloom-filter-view.demo'

const view = (more: Partial<BloomFilterViewProps> = {}) => (
  <BloomFilterView label="Filter" defaultAdded={['bee', 'fox', 'yak']} {...more} />
)
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const type = async (word: string) => {
  await userEvent.clear(screen.getByRole('textbox', { name: 'word' }))
  await userEvent.type(screen.getByRole('textbox', { name: 'word' }), word)
}
const verdict = () => screen.getAllByRole('status').at(-1)?.textContent
const lines = () => screen.queryAllByRole('listitem').map((item) => item.textContent)

afterEach(() => vi.restoreAllMocks())

function Page() {
  const [added, setAdded] = useState<readonly string[]>(['bee'])
  return <BloomFilterView label="Mine" added={added} onAddedChange={setAdded} />
}

describe('BloomFilterView', () => {
  it('is certain about a no, and says which place shows it', async () => {
    const onAsk = vi.fn()
    render(view({ onAsk }))
    await type('deer{Enter}')
    expect(verdict()).toBe('Certainly not. Place 8 is 0, and "deer" would have turned it on.')
    expect(lines()).toEqual([
      'hash 1 leads to place 8, which is 0',
      'hash 2 leads to place 4, which is 1',
      'hash 3 leads to place 11, which is 0',
    ])
    expect(onAsk).toHaveBeenCalledWith('deer', false)
  })

  it('only says perhaps to a yes, and owns up to a false positive', async () => {
    const onAsk = vi.fn()
    render(view({ onAsk }))
    await type('fox')
    await press('Is it in?')
    expect(verdict()).toBe('Perhaps. All its places are 1, and "fox" was added.')
    await type('elk')
    await press('Is it in?')
    expect(verdict()).toContain('"elk" was never added')
    expect(verdict()).toContain('false positive')
    expect(onAsk.mock.calls).toEqual([
      ['fox', true],
      ['elk', true],
    ])
  })

  it('turns bits on with a new word, and empties again', async () => {
    const onAddedChange = vi.fn()
    render(view({ onAddedChange }))
    expect(screen.getByText('Added: bee, fox, yak. 9 of 16 places are 1.')).toBeTruthy()
    await type(' deer ')
    await press('Add it')
    expect(verdict()).toBe('"deer" is in. It turned 2 places from 0 to 1.')
    expect(onAddedChange).toHaveBeenLastCalledWith(['bee', 'fox', 'yak', 'deer'])
    await type('elk')
    await press('Add it')
    expect(verdict()).toBe('"elk" is in. All its places were 1 already, so nothing changed.')
    await press('Add it')
    expect(onAddedChange).toHaveBeenCalledTimes(2)
    await press('Empty')
    expect(screen.getByText('Added: nothing yet. 0 of 16 places are 1.')).toBeTruthy()
    expect(verdict()).toBe('Add a word, or ask for one.')
    // It cannot be pressed again, but the focus stays where the reader is.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Empty' }))
  })

  it('does nothing without a word', async () => {
    const onAsk = vi.fn()
    render(view({ onAsk }))
    await type('  {Enter}')
    await press('Add it')
    expect(onAsk).not.toHaveBeenCalled()
    expect(verdict()).toBe('Add a word, or ask for one.')
  })

  it('leaves the words to the page when it keeps them', async () => {
    const { unmount } = render(<Page />)
    await type('fox')
    await press('Add it')
    expect(verdict()).toBe('"fox" is in. It turned 3 places from 0 to 1.')
    expect(screen.getByText(/^Added: bee, fox\./)).toBeTruthy()
    unmount()
    const { rerender } = render(view({ added: ['bee'] }))
    rerender(view({ added: [] }))
    expect(screen.getByText(/^Added: nothing yet\./)).toBeTruthy()
  })

  it('plays the story, and what the captions claim is true', () => {
    const show = vi.spyOn(Wire.prototype, 'show')
    const { rerender } = render(view({ frames: story, step: 0 }))
    expect(screen.queryByRole('textbox')).toBeNull()
    const at = (step: number) => {
      show.mockClear()
      act(() => rerender(view({ frames: story, step })))
      return show.mock.calls.map(([signal]) => signal)
    }
    at(1)
    expect(screen.getByText('"bee" is in. It turned 3 places from 0 to 1.')).toBeTruthy()
    expect(at(4)).toContain('open')
    expect(screen.getByText(/^Certainly not/)).toBeTruthy()
    expect(at(5)).not.toContain('open')
    expect(screen.getByText(/"fox" was added/)).toBeTruthy()
    at(6)
    expect(screen.getByText(/"elk" was never added/)).toBeTruthy()
    rerender(view({ frames: story, step: 6, describe: ({ ask }) => `Asked: ${ask}` }))
    expect(lines()).toEqual(['Asked: elk'])
  })

  it('takes words, a size that cannot be drawn, and a wrong frame', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { rerender } = render(
      view({
        bits: 1000,
        frames: [{ caption: '', added: [], add: 'a', ask: 'b' }],
        labels: { added: 'Drin:' },
      }),
    )
    expect(screen.getByText(/^Drin: a\. \d of 128/)).toBeTruthy()
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'BloomFilterView: `bits` is 1000, but needs a whole number from 2 to 128.',
      'BloomFilterView: frame 0: it has both `add` and `ask`, so `ask` is left out.',
    ])
    rerender(view({ frames: [] }))
    expect(screen.getByRole('figure')).toBeTruthy()
  })
})
