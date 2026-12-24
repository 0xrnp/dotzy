import { fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LinkCard } from '.'

afterEach(() => getSelection()?.removeAllRanges())

function setup() {
  const follow = vi.fn((event: MouseEvent) => event.preventDefault())
  render(
    <LinkCard
      href="/lamp"
      title="The lamp"
      description="It still runs."
      site="keeper.example"
      renderLink={(props) => (
        <a {...props} ref={(link) => link?.addEventListener('click', follow)} />
      )}
    />,
  )
  return follow
}

describe('LinkCard', () => {
  it('has one link, named by the title', () => {
    setup()
    expect(screen.getByRole('link', { name: 'The lamp' }).getAttribute('href')).toBe('/lamp')
  })

  it('follows the link once, wherever it is pressed, with the keys that were held', () => {
    const follow = setup()
    fireEvent.click(screen.getByText('It still runs.'))
    expect(follow).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('keeper.example'), { metaKey: true })
    expect(follow.mock.lastCall?.[0].metaKey).toBe(true)
    fireEvent.click(screen.getByRole('link'))
    expect(follow).toHaveBeenCalledTimes(3)
  })

  it('stays when text was selected', () => {
    const follow = setup()
    const text = screen.getByText('It still runs.')
    getSelection()?.selectAllChildren(text)
    fireEvent.click(text)
    expect(follow).not.toHaveBeenCalled()
  })

  it('tells the page of a press, which can stop it', () => {
    const onClick = vi.fn()
    render(<LinkCard href="#lamp" title="The lamp" description="Runs" onClick={onClick} />)
    fireEvent.click(screen.getByText('Runs'))
    expect(location.hash).toBe('#lamp')
    expect(onClick).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('link'))
    expect(onClick).toHaveBeenCalledTimes(2)
    location.hash = ''
    onClick.mockImplementation((event: Event) => event.preventDefault())
    fireEvent.click(screen.getByText('Runs'))
    expect(location.hash).toBe('')
  })

  it('is complete in HTML made on a server', () => {
    const html = renderToStaticMarkup(<LinkCard href="/lamp" title="The lamp" description="Runs" />)
    expect(html).toContain('href="/lamp"')
    expect(html).toContain('Runs')
  })
})
