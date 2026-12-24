import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dotwork } from '../look/provider'
import { savedThemeScript, ThemePicker, type ThemePickerProps, useSavedTheme } from '.'

const KEY = 'dotwork-theme'
const DEFAULTS = { theme: 'petrol', mode: 'dark' } as const

function Site({ storageKey, script }: { storageKey?: string; script?: string }) {
  const saved = useSavedTheme({ defaults: DEFAULTS, storageKey })
  return (
    <Dotwork {...saved.provider} data-testid="site">
      {script ? <script>{script}</script> : null}
      <ThemePicker {...saved.picker} />
      <button type="button" onClick={() => saved.save({ mode: 'light' })}>
        lights on
      </button>
    </Dotwork>
  )
}
const site = () => screen.getByTestId('site').dataset
const shown = () => `${site().dwTheme} ${site().dwMode}`
const stored = (key = KEY) => JSON.parse(localStorage.getItem(key) ?? 'null')
const open = () => userEvent.click(screen.getByRole('button', { name: 'Theme' }))
const closed = () => waitFor(() => expect(screen.queryByRole('radio', { name: 'Nord' })).toBeNull())

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('ThemePicker', () => {
  it('shows each theme as the arrows move, and keeps the last one', async () => {
    render(<Site />)
    expect(shown()).toBe('petrol dark')
    await open()
    expect(screen.getByRole('radio', { name: 'Petrol' }).getAttribute('aria-checked')).toBe('true')
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Petrol'))
    await userEvent.keyboard('{ArrowDown}')
    expect(shown()).toBe('iris dark')
    expect(stored()).toBeNull()
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await closed()
    expect(shown()).toBe('catppuccin dark')
    expect(stored()).toEqual({ theme: 'catppuccin', mode: 'dark', motion: 'lively' })
  })

  it('goes back on Escape', async () => {
    render(<Site />)
    await open()
    await waitFor(() => expect(document.activeElement?.textContent).toContain('Petrol'))
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await userEvent.click(screen.getByRole('radio', { name: 'Light' }))
    expect(shown()).toBe('catppuccin light')
    await userEvent.keyboard('{Escape}')
    await closed()
    expect(shown()).toBe('petrol dark')
    expect(stored()).toBeNull()
  })

  it('lets a visitor stop what keeps moving', async () => {
    const { container } = render(<Site />)
    await open()
    await userEvent.click(screen.getByRole('radio', { name: 'Off' }))
    expect(container.querySelector('[data-dw]')?.getAttribute('data-dw-motion')).toBe('off')
    await userEvent.keyboard('{Enter}')
    await userEvent.click(document.body)
    await waitFor(() => expect(stored()).toMatchObject({ motion: 'off' }))
  })

  it('keeps what is shown when the visitor presses elsewhere', async () => {
    render(<Site />)
    await open()
    await userEvent.click(screen.getByRole('radio', { name: 'Nord' }))
    await userEvent.click(document.body)
    await closed()
    expect(stored()).toEqual({ theme: 'nord', mode: 'dark', motion: 'lively' })
  })

  it('works alone, offers the themes it is given, and paints each in its own colours', async () => {
    const onValueChange = vi.fn<NonNullable<ThemePickerProps['onValueChange']>>()
    render(
      <ThemePicker
        label="Farben"
        themes={[
          { value: 'ink', label: 'Tinte' },
          { value: 'my-own', label: 'Meins' },
        ]}
        onValueChange={onValueChange}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Farben' }))
    const mine = screen.getByRole('radio', { name: 'Meins' })
    expect(mine.dataset).toMatchObject({ dwTheme: 'my-own', dwMode: 'system' })
    expect(screen.queryByRole('radio', { name: 'Nord' })).toBeNull()
    await userEvent.click(mine)
    await userEvent.click(document.body)
    expect(onValueChange.mock.calls).toEqual([[{ theme: 'my-own', mode: 'system' }]])
  })
})

describe('useSavedTheme', () => {
  it('starts with what was saved, and with the defaults when that makes no sense', () => {
    localStorage.setItem(KEY, '{"theme":"nord","mode":"light"}')
    const { unmount } = render(<Site />)
    expect(shown()).toBe('nord light')
    unmount()
    for (const nonsense of ['{broken', '"nord"', 'null', '{"theme":4,"mode":"midnight"}']) {
      localStorage.setItem(KEY, nonsense)
      const { unmount } = render(<Site />)
      expect(shown()).toBe('petrol dark')
      unmount()
    }
  })

  it('works for as long as the page is open when storage is blocked', async () => {
    const blocked = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
    vi.spyOn(globalThis, 'localStorage', 'get').mockImplementation(blocked)
    render(<Site storageKey="blocked" />)
    expect(shown()).toBe('petrol dark')
    await userEvent.click(screen.getByRole('button', { name: 'lights on' }))
    expect(shown()).toBe('petrol light')
  })

  it('follows other tabs', () => {
    render(<Site />)
    const other = (value: string | null, key: string | null = KEY) =>
      act(() => {
        if (value === null) localStorage.clear()
        else localStorage.setItem(key ?? '', value)
        window.dispatchEvent(new StorageEvent('storage', { key }))
      })
    other('{"theme":"gruvbox","mode":"light"}')
    expect(shown()).toBe('gruvbox light')
    other('{"theme":"nord","mode":"light"}', 'something-else')
    expect(shown()).toBe('gruvbox light')
    other(null, null)
    expect(shown()).toBe('petrol dark')
  })
})

describe('savedThemeScript', () => {
  // The way a browser runs it, with nothing of this module in reach.
  const run = (code: string) => new Function(code)()

  it('puts the saved choice on the page, and leaves the page alone without one', () => {
    const root = document.documentElement
    root.dataset.dwTheme = 'petrol'
    run(savedThemeScript())
    expect(root.dataset.dwTheme).toBe('petrol')
    localStorage.setItem(KEY, '{"theme":"nord","mode":"midnight"}')
    run(savedThemeScript())
    expect(root.dataset.dwTheme).toBe('nord')
    expect(root.dataset.dwMode).toBeUndefined()
    localStorage.setItem('mine', '{"mode":"light","motion":"off"}')
    run(savedThemeScript({ storageKey: 'mine' }))
    expect(root.dataset.dwMode).toBe('light')
    expect(root.dataset.dwMotion).toBe('off')
    localStorage.setItem(KEY, '{broken')
    expect(() => run(savedThemeScript())).not.toThrow()
    delete root.dataset.dwTheme
    delete root.dataset.dwMode
    delete root.dataset.dwMotion
  })

  it('cannot be ended early by a key', () => {
    const key = '</script><script>alert(1)</script>'
    const code = savedThemeScript({ storageKey: key })
    expect(code).not.toContain('<')
    localStorage.setItem(key, '{"theme":"iris"}')
    run(code)
    expect(document.documentElement.dataset.dwTheme).toBe('iris')
    delete document.documentElement.dataset.dwTheme
  })

  it('lets React take over a corrected page without a complaint', async () => {
    const complain = vi.spyOn(console, 'error').mockImplementation(() => {})
    const box = document.createElement('div')
    document.body.append(box)
    const script = savedThemeScript()
    box.innerHTML = renderToString(<Site script={script} />)
    expect(shown()).toBe('petrol dark')

    localStorage.setItem(KEY, '{"theme":"nord","mode":"light"}')
    // `innerHTML` does not run scripts, so this stands in for the parser.
    vi.spyOn(document, 'currentScript', 'get').mockReturnValue(box.querySelector('script'))
    run(script)
    expect(shown()).toBe('nord light')

    const root = await act(async () => hydrateRoot(box, <Site script={script} />))
    expect(shown()).toBe('nord light')
    expect(complain).not.toHaveBeenCalled()
    act(() => root.unmount())
    box.remove()
  })
})
