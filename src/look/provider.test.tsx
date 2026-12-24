import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dotwork, useDotwork } from './provider'

const Probe = () => {
  const { motion, portal } = useDotwork()
  return <output>{`${motion} ${portal ? 'portal' : 'none'}`}</output>
}

afterEach(() => vi.restoreAllMocks())

describe('Dotwork', () => {
  it('lets work flow, and gives components a portal inside the theme', () => {
    render(
      <Dotwork>
        <Probe />
      </Dotwork>,
    )
    expect(screen.getByRole('status').textContent).toBe('lively portal')
  })

  it('puts colours of your own over any theme', () => {
    render(
      <Dotwork
        data-testid="root"
        theme="nord"
        colors={{ hot: 'oklch(0.6 0.2 30)', done: 'var(--dw-good)' }}
        style={{ padding: 4 }}
      />,
    )
    const { style, dataset } = screen.getByTestId('root')
    expect(style.getPropertyValue('--dw-hot')).toBe('oklch(0.6 0.2 30)')
    expect(style.getPropertyValue('--dw-done')).toBe('var(--dw-good)')
    expect(style.padding).toBe('4px')
    expect(dataset.dwTheme).toBe('nord')
  })

  it('says which side of the theme to use, and follows the system by default', () => {
    render(
      <>
        <Dotwork data-testid="own" theme="catppuccin" />
        <Dotwork data-testid="light" theme="nord" mode="light" />
      </>,
    )
    expect(screen.getByTestId('own').dataset).toMatchObject({
      dwTheme: 'catppuccin',
      dwMode: 'system',
    })
    expect(screen.getByTestId('light').dataset.dwMode).toBe('light')
  })

  it('lets reduced motion win over the motion prop', () => {
    const real = window.matchMedia
    vi.spyOn(window, 'matchMedia').mockImplementation((q) =>
      Object.assign(real(q), { matches: true }),
    )
    render(
      <Dotwork motion="lively">
        <Probe />
      </Dotwork>,
    )
    expect(screen.getByRole('status').textContent).toContain('off')
  })
})
