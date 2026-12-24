import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Dotwork } from '../look/provider'
import { HoverCard } from '.'

const setup = () =>
  render(
    <Dotwork>
      <HoverCard delay={0} closeDelay={0} trigger={<a href="#team">team</a>}>
        six services
      </HoverCard>
    </Dotwork>,
  )

describe('HoverCard', () => {
  it('shows on keyboard focus of the link, and Escape hides it without moving focus', async () => {
    setup()
    await userEvent.tab()
    const card = await screen.findByText('six services')
    expect(card.closest('[data-dw-portal]')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByText('six services')).toBeNull())
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'team' }))
  })

  it('shows on hover, and the link stays a link', async () => {
    setup()
    const link = screen.getByRole('link', { name: 'team' })
    expect(link.getAttribute('href')).toBe('#team')
    await userEvent.hover(link)
    await screen.findByText('six services')
  })
})
