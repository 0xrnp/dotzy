import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dotzy, useDotzy } from './provider'

const Probe = () => {
  const { motion, portal } = useDotzy()
  return <output>{`${motion} ${portal ? 'portal' : 'none'}`}</output>
}

afterEach(() => vi.restoreAllMocks())

describe('Dotzy', () => {
  it('lets work flow, and gives components a portal inside the theme', () => {
    render(
      <Dotzy>
        <Probe />
      </Dotzy>,
    )
    expect(screen.getByRole('status').textContent).toBe('lively portal')
  })

  it('puts colours of your own over any theme', () => {
    render(
      <Dotzy
        data-testid="root"
        theme="nord"
        colors={{ hot: 'oklch(0.6 0.2 30)', done: 'var(--dz-good)' }}
        style={{ padding: 4 }}
      />,
    )
    const { style, dataset } = screen.getByTestId('root')
    expect(style.getPropertyValue('--dz-hot')).toBe('oklch(0.6 0.2 30)')
    expect(style.getPropertyValue('--dz-done')).toBe('var(--dz-good)')
    expect(style.padding).toBe('4px')
    expect(dataset.dzTheme).toBe('nord')
  })

  it('says which side of the theme to use, and follows the system by default', () => {
    render(
      <>
        <Dotzy data-testid="own" theme="catppuccin" />
        <Dotzy data-testid="light" theme="nord" mode="light" />
      </>,
    )
    expect(screen.getByTestId('own').dataset).toMatchObject({
      dzTheme: 'catppuccin',
      dzMode: 'system',
    })
    expect(screen.getByTestId('light').dataset.dzMode).toBe('light')
  })

  it('lets reduced motion win over the motion prop', () => {
    const real = window.matchMedia
    vi.spyOn(window, 'matchMedia').mockImplementation((q) =>
      Object.assign(real(q), { matches: true }),
    )
    render(
      <Dotzy motion="lively">
        <Probe />
      </Dotzy>,
    )
    expect(screen.getByRole('status').textContent).toContain('off')
  })
})
