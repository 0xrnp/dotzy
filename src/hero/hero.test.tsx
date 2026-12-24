import { render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Hero } from '.'
import { fitName } from './fit-name'

describe('fitName', () => {
  it('keeps a name on one line while its letters stay large', () => {
    expect(fitName('wren tallow', 1160)).toBe('wren tallow')
    expect(fitName('wren tallow', 320)).toBe('wren\ntallow')
    expect(fitName('Ana de la Cruz y Montes', 700)).toBe('Ana de la Cruz\ny Montes')
  })

  it('never cuts a word, and leaves lines alone that were given', () => {
    expect(fitName('Bartholomea', 280)).toBe('Bartholomea')
    expect(fitName('Quill-Ostrander', 360)).toBe('Quill-\nOstrander')
    expect(fitName('Quill-Ostrander', 1160)).toBe('Quill-Ostrander')
    expect(fitName('wren\ntallow', 1160)).toBe('wren\ntallow')
    expect(fitName('wren tallow', 0)).toBe('wren tallow')
  })
})

describe('Hero', () => {
  it('has the name as the heading, then the text, then what is live', () => {
    render(
      <Hero
        name="wren tallow"
        tagline="Builds storage"
        intro={<p>Mostly logs.</p>}
        actions={<button type="button">write</button>}
        live={<output>working</output>}
        data-testid="hero"
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'wren tallow' })).toBeTruthy()
    expect(screen.getByTestId('hero').textContent).toBe(
      'wren tallowBuilds storageMostly logs.writeworking',
    )
  })

  it('shows the name as plain text before scripts run', () => {
    const html = renderToStaticMarkup(<Hero name="wren tallow" headingLevel={2} />)
    expect(html).toContain('>wren tallow</h2>')
    expect(html).not.toContain('dw-hidden')
    expect(html).not.toContain('<canvas')
  })
})
