import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { List } from '.'

describe('List', () => {
  it('makes rows links or buttons, with trailing controls pressed on their own', async () => {
    const open = vi.fn()
    const remove = vi.fn()
    render(
      <List
        aria-label="files"
        items={[
          { id: 'a', title: 'guide', href: '/guide' },
          {
            id: 'b',
            title: 'notes',
            onPress: open,
            trailing: (
              <button type="button" onClick={remove}>
                delete
              </button>
            ),
          },
        ]}
      />,
    )
    expect(screen.getByRole('list', { name: 'files' })).toBeDefined()
    expect(screen.getByRole('link', { name: 'guide' }).getAttribute('href')).toBe('/guide')
    await userEvent.click(screen.getByRole('button', { name: 'delete' }))
    expect(open).not.toHaveBeenCalled()
    screen.getByRole('button', { name: 'notes' }).focus()
    await userEvent.keyboard('{Enter}')
    expect(open).toHaveBeenCalledTimes(1)
  })

  it('uses the given link and says when it is empty', () => {
    const { rerender } = render(
      <List
        items={[{ id: 'a', title: 'guide', href: '/guide' }]}
        renderLink={({ href, ...props }) => <a {...props} href={`/app${href}`} />}
      />,
    )
    expect(screen.getByRole('link').getAttribute('href')).toBe('/app/guide')
    rerender(<List items={[]} />)
    expect(screen.getByRole('listitem').textContent).toBe('Nothing here yet')
  })
})
