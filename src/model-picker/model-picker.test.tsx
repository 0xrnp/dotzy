import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { type ModelOption, ModelPicker } from '.'
import { shortTokens } from './tokens'

const models: ModelOption[] = [
  {
    id: 'large',
    name: 'Heron Large',
    group: 'Lakeside',
    goodAt: 'Long work',
    context: 1_000_000,
    price: { input: 4, output: 1.2 },
  },
  { id: 'next', name: 'Heron Next', group: 'Lakeside', unavailable: 'Ask your admin' },
  { id: 'cobalt', name: 'Cobalt', group: 'Mill Street', price: { input: 0, output: 0 } },
]
const picker = () => screen.getByRole('combobox', { name: 'Model' })
const open = async () => {
  await userEvent.click(picker())
  return screen.findAllByRole('option')
}

describe('ModelPicker', () => {
  it('says what each model is good at, holds and costs', async () => {
    render(<ModelPicker models={models} />)
    const [large, , cobalt] = await open()
    expect(large?.textContent).toBe('Heron Large. Long work. 1M context. $4 in, $1.20 out')
    expect(cobalt?.textContent).toBe('Cobalt. free')
    expect(screen.getByRole('group', { name: 'Mill Street' })).toBeTruthy()
    expect(screen.getByText('Prices are for a million tokens')).toBeTruthy()
  })

  it('gives the id of the chosen model, and not of one that cannot be used', async () => {
    const onValueChange = vi.fn()
    render(<ModelPicker models={models} onValueChange={onValueChange} />)
    const [, next] = await open()
    expect(next?.getAttribute('aria-disabled')).toBe('true')
    expect(next?.textContent).toContain('Ask your admin')
    if (next) await userEvent.click(next)
    expect(onValueChange).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('option', { name: /Cobalt/ }))
    expect(onValueChange.mock.calls).toEqual([['cobalt']])
    expect(picker().textContent).toBe('Cobalt')
  })

  it('finds a model by any words about it, in any order', async () => {
    render(<ModelPicker models={models} search />)
    await open()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find a model' }), 'work lakeside')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(picker().textContent).toBe('Heron Large'))
  })

  it('has a search only when there is much to search in', async () => {
    render(<ModelPicker models={models} />)
    await open()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('stands bad data: a repeated id, an unknown currency, numbers that are none', async () => {
    const odd: ModelOption[] = [
      { id: 'a', name: 'A', context: Number.NaN, price: { input: -1, output: 2 } },
      { id: 'a', name: 'A again' },
      { id: 'b', name: '', price: { input: 1, output: 2, currency: 'nonsense' } },
    ]
    render(<ModelPicker models={odd} />)
    const items = await open()
    expect(items.map((item) => item.textContent)).toEqual(['A', 'b. 1 nonsense in, 2 nonsense out'])
  })

  it('shows the id of a chosen model that is not in the list any more', () => {
    render(<ModelPicker models={models} value="retired-1" />)
    expect(picker().textContent).toBe('retired-1')
    expect(screen.getByText('This model is no longer offered')).toBeTruthy()
  })

  it('goes with a form, also from outside of it', async () => {
    render(
      <>
        <form id="chat" />
        <ModelPicker models={models} name="model" form="chat" defaultValue="large" />
      </>,
    )
    const form = document.querySelector('form')
    const sent = () => form && new FormData(form).get('model')
    expect(sent()).toBe('large')
    await open()
    await userEvent.click(screen.getByRole('option', { name: /Cobalt/ }))
    expect(sent()).toBe('cobalt')
  })

  it('goes back to where it began when its form is reset', async () => {
    render(
      <form>
        <ModelPicker models={models} defaultValue="large" />
        <button type="reset">reset</button>
      </form>,
    )
    await open()
    await userEvent.click(screen.getByRole('option', { name: /Cobalt/ }))
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(picker().textContent).toBe('Heron Large')
  })

  it('writes sizes as everyone does, wherever the reader is', () => {
    const written = [0, 950, 8000, 1500, 200_000, 999_999, 1_000_000, 1_048_576, 2_500_000]
    expect(written.map((count) => shortTokens(count, 'en-IN'))).toEqual([
      '0',
      '950',
      '8K',
      '1.5K',
      '200K',
      '1M',
      '1M',
      '1M',
      '2.5M',
    ])
  })

  it('says that models are on their way, or that there are none', async () => {
    const { rerender } = render(<ModelPicker models={[]} loading />)
    await userEvent.click(picker())
    expect(await screen.findByText('Loading the models')).toBeTruthy()
    rerender(<ModelPicker models={[]} />)
    expect(screen.getByText('No models to choose from')).toBeTruthy()
  })

  it('shows characters that hide or turn the words about a model around', async () => {
    const odd = {
      id: 'a',
      name: 'A\u202Eb',
      group: 'c\u200Bd',
      goodAt: 'e\u2066f',
      unavailable: 'g\u2069h',
    }
    render(<ModelPicker models={[odd]} value="a" />)
    expect(picker().textContent).toBe('A\\u202Eb')
    const [item] = await open()
    expect(item?.textContent).toBe('A\\u202Eb. e\\u2066f. g\\u2069h')
    expect(screen.getByRole('group', { name: 'c\\u200Bd' })).toBeTruthy()
  })

  it('says why the chosen model cannot be used, before anyone opens the list', () => {
    const { rerender } = render(<ModelPicker models={models} value="next" />)
    expect(screen.getByText('Ask your admin')).toBeTruthy()
    rerender(<ModelPicker models={models} value="next" error="Choose another one" />)
    expect(screen.queryByText('Ask your admin')).toBeNull()
    // Nobody knows yet what is offered.
    rerender(<ModelPicker models={[]} value="next" loading />)
    expect(screen.queryByText(/no longer/)).toBeNull()
    rerender(<ModelPicker models={models} value={null} />)
    expect(screen.queryByText(/no longer/)).toBeNull()
  })
})
