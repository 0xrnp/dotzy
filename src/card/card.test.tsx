import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Card } from '.'

describe('Card', () => {
  it('names an article by its title', () => {
    render(
      <Card as="article" title="Backup" footer="daily">
        body
      </Card>,
    )
    expect(screen.getByRole('article', { name: 'Backup' }).textContent).toBe('Backupbodydaily')
    expect(screen.getByRole('heading', { level: 3, name: 'Backup' })).toBeDefined()
  })
})
