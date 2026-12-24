import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dotwork, useLook } from './provider'

const Probe = () => {
  const { look, motion, portal } = useLook()
  return <output>{`${look.name} ${motion} ${portal ? 'portal' : 'none'}`}</output>
}

afterEach(() => vi.restoreAllMocks())

describe('Dotwork', () => {
  it('gives components a look, calm motion and a portal inside the theme', () => {
    render(
      <Dotwork>
        <Probe />
      </Dotwork>,
    )
    expect(screen.getByRole('status').textContent).toBe('dot calm portal')
  })

  it('turns custom colours into variables', () => {
    render(<Dotwork data-testid="root" theme={{ hot: 'oklch(0.6 0.2 30)' }} />)
    const root = screen.getByTestId('root')
    expect(root.style.getPropertyValue('--dw-hot')).toBe('oklch(0.6 0.2 30)')
    expect(root.dataset.dwTheme).toBe('ink')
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
