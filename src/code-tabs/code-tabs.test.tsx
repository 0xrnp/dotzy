import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CodeTabs } from '.'

beforeEach(() => localStorage.clear())

const items = ['npm', 'pnpm', 'bun'].map((label) => ({ label, code: `${label} add @0xrnp/dotzy` }))
const set = (name: string) => within(screen.getByRole('tablist', { name }))
const chosen = (name: string) => set(name).getByRole('tab', { selected: true }).textContent

describe('CodeTabs', () => {
  it('follows the choice of its group, and nobody else does', async () => {
    render(
      <>
        <CodeTabs label="one" items={items} group="pm" />
        <CodeTabs label="two" items={items} group="pm" />
        <CodeTabs label="without it" items={items.slice(0, 1)} group="pm" />
        <CodeTabs label="alone" items={items} />
      </>,
    )
    await userEvent.click(set('one').getByRole('tab', { name: 'pnpm' }))
    expect(['one', 'two', 'without it', 'alone'].map(chosen)).toEqual([
      'pnpm',
      'pnpm',
      'npm',
      'npm',
    ])
  })

  it('remembers the choice, and hears of one made in another tab of the browser', async () => {
    const first = render(<CodeTabs label="one" items={items} group="pm" />)
    await userEvent.click(set('one').getByRole('tab', { name: 'bun' }))
    first.unmount()
    render(<CodeTabs label="one" items={items} group="pm" />)
    expect(chosen('one')).toBe('bun')
    act(() => {
      localStorage.setItem('dotzy-code-pm', 'pnpm')
      dispatchEvent(new StorageEvent('storage', { key: 'dotzy-code-pm' }))
    })
    expect(chosen('one')).toBe('pnpm')
  })

  it('still works when the browser stores nothing', async () => {
    const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    render(
      <>
        <CodeTabs label="one" items={items} group="blocked" />
        <CodeTabs label="two" items={items} group="blocked" />
      </>,
    )
    await userEvent.click(set('one').getByRole('tab', { name: 'bun' }))
    expect(chosen('two')).toBe('bun')
    blocked.mockRestore()
  })

  it('follows its prop when controlled', async () => {
    const change = vi.fn()
    render(
      <>
        <CodeTabs label="one" items={items} group="pm" value="npm" onValueChange={change} />
        <CodeTabs label="two" items={items} group="pm" />
      </>,
    )
    await userEvent.click(set('one').getByRole('tab', { name: 'bun' }))
    expect(change.mock.lastCall?.[0]).toBe('bun')
    expect(['one', 'two'].map(chosen)).toEqual(['npm', 'npm'])
  })

  it('has every version in HTML made on a server', () => {
    const html = renderToStaticMarkup(<CodeTabs items={items} />)
    for (const { code } of items) expect(html).toContain(code)
  })
})
