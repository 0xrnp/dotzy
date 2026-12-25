import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Kbd } from '.'

const on = (agent: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent)
const shown = (root: HTMLElement) =>
  [...root.querySelectorAll('[aria-hidden]')].map((e) => e.textContent)
const spoken = (root: HTMLElement) => root.querySelector('.dz-hidden')?.textContent

afterEach(() => vi.restoreAllMocks())

describe('Kbd', () => {
  it('shows and reads Command on Apple', () => {
    on('Mozilla/5.0 (Macintosh)')
    const { container } = render(<Kbd keys="mod+k" />)
    expect(shown(container)).toEqual(['Cmd', 'K'])
    expect(spoken(container)).toBe('Command K')
  })

  it('shows and reads Control elsewhere', () => {
    on('Mozilla/5.0 (Windows NT 10.0)')
    const { container } = render(<Kbd keys="mod+shift+arrowup" />)
    expect(shown(container)).toEqual(['Ctrl', 'Shift', '↑'])
    expect(spoken(container)).toBe('Control Shift Up arrow')
  })

  it('keeps the plus key', () => {
    on('Mozilla/5.0 (Windows NT 10.0)')
    const { container } = render(<Kbd keys="mod++" />)
    expect(spoken(container)).toBe('Control Plus')
  })

  it('renders on the server the same way on every device', () => {
    on('Mozilla/5.0 (Macintosh)')
    expect(renderToString(<Kbd keys="mod+k" />)).toContain('Control K')
  })
})
