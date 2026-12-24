import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Toolbar, ToolbarButton, ToolbarGroup, ToolbarLink, ToolbarToggle } from '.'

const button = (name: string) => screen.getByRole('button', { name })

describe('Toolbar', () => {
  it('is one Tab stop with arrows inside', async () => {
    const onClick = vi.fn()
    render(
      <>
        <Toolbar label="Text">
          <ToolbarGroup label="Style">
            <ToolbarToggle>bold</ToolbarToggle>
            <ToolbarButton onClick={onClick}>undo</ToolbarButton>
          </ToolbarGroup>
          <ToolbarLink href="/history">history</ToolbarLink>
        </Toolbar>
        <button type="button">after</button>
      </>,
    )
    expect(screen.getByRole('toolbar', { name: 'Text' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Style' })).toBeTruthy()
    await userEvent.tab()
    expect(document.activeElement).toBe(button('bold'))
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(button('undo'))
    await userEvent.keyboard('{Enter}')
    expect(onClick).toHaveBeenCalledTimes(1)
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'history' }))
    await userEvent.tab()
    expect(document.activeElement).toBe(button('after'))
  })

  it('toggles by keyboard, controlled or not', async () => {
    const onPressedChange = vi.fn()
    render(
      <Toolbar label="Text">
        <ToolbarToggle>bold</ToolbarToggle>
        <ToolbarToggle pressed={false} onPressedChange={onPressedChange}>
          italic
        </ToolbarToggle>
      </Toolbar>,
    )
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(button('bold').getAttribute('aria-pressed')).toBe('true')
    await userEvent.keyboard('{ArrowRight} ')
    expect(onPressedChange).toHaveBeenCalledWith(true, expect.anything())
    expect(button('italic').getAttribute('aria-pressed')).toBe('false')
  })

  it('keeps a disabled button reachable but inert, and marks the current link', async () => {
    const onClick = vi.fn()
    render(
      <Toolbar label="Text">
        <ToolbarButton disabled onClick={onClick}>
          redo
        </ToolbarButton>
        <ToolbarLink href="/editor" current renderLink={(props) => <a data-router="" {...props} />}>
          editor
        </ToolbarLink>
      </Toolbar>,
    )
    await userEvent.tab()
    expect(document.activeElement).toBe(button('redo'))
    await userEvent.keyboard('{Enter}')
    expect(onClick).not.toHaveBeenCalled()
    const editor = screen.getByRole('link', { name: 'editor' })
    expect(editor.getAttribute('aria-current')).toBe('page')
    expect(editor.getAttribute('href')).toBe('/editor')
    expect(editor.hasAttribute('data-router')).toBe(true)
  })
})
