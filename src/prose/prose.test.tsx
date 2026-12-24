import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Prose } from '.'

describe('Prose', () => {
  it('leaves the HTML and its roles as they are', () => {
    render(
      <Prose data-testid="prose">
        <h2>Title</h2>
        <a href="/x">release notes</a>
      </Prose>,
    )
    expect(screen.getByRole('heading', { name: 'Title' })).toBeDefined()
    expect(screen.getByRole('link', { name: 'release notes' })).toBeDefined()
    expect(screen.getByTestId('prose').className).toBe('dw-prose')
  })
})
