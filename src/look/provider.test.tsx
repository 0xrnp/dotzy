import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useLook, Wirework } from './provider'

const Probe = () => {
  const { look, motion, portal } = useLook()
  return <output>{`${look.name} ${motion} ${portal ? 'portal' : 'none'}`}</output>
}

afterEach(() => vi.restoreAllMocks())

describe('Wirework', () => {
  it('gives components a look, calm motion and a portal inside the theme', () => {
    render(
      <Wirework>
        <Probe />
      </Wirework>,
    )
    expect(screen.getByRole('status').textContent).toBe('wire calm portal')
  })

  it('turns custom colours into variables', () => {
    render(<Wirework data-testid="root" theme={{ hot: 'oklch(0.6 0.2 30)' }} />)
    const root = screen.getByTestId('root')
    expect(root.style.getPropertyValue('--ww-hot')).toBe('oklch(0.6 0.2 30)')
    expect(root.dataset.wwTheme).toBe('custom')
  })

  it('lets reduced motion win over the motion prop', () => {
    const real = window.matchMedia
    vi.spyOn(window, 'matchMedia').mockImplementation((q) =>
      Object.assign(real(q), { matches: true }),
    )
    render(
      <Wirework motion="lively">
        <Probe />
      </Wirework>,
    )
    expect(screen.getByRole('status').textContent).toContain('off')
  })
})
