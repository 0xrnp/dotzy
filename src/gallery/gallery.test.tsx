import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dotwork } from '../look/provider'
import { Gallery } from '.'

afterEach(() => vi.restoreAllMocks())

const pictures = ['one', 'two', 'three', 'four'].map((name) => ({
  src: `${name}.jpg`,
  large: `${name}-large.jpg`,
  alt: `Picture ${name}`,
  caption: `About ${name}`,
  width: 300,
  height: 200,
}))

/** The test browser lays nothing out and scrolls nowhere, so scrolling is done here. */
function scrolling() {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100)
  vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(function (
    this: Element,
    to?: ScrollToOptions | number,
  ) {
    if (typeof to !== 'object') return
    this.scrollLeft = to.left ?? 0
    fireEvent.scroll(this)
  })
}
const opened = async () => within(await screen.findByRole('dialog', { name: 'Hills' }))
const thumb = (name: string) => screen.getByRole('link', { name: `Picture ${name}` })

describe('Gallery', () => {
  it('opens the pressed picture, moves with the keys, and gives focus back to the last one', async () => {
    scrolling()
    render(
      <Dotwork>
        <Gallery label="Hills" pictures={pictures} />
      </Dotwork>,
    )
    await userEvent.click(thumb('two'))
    const dialog = await opened()
    expect(dialog.getByText('2 of 4')).toBeTruthy()
    expect(dialog.getByRole('list').scrollLeft).toBe(100)
    expect(dialog.getByText('About two')).toBeTruthy()
    const next = dialog.getByRole('button', { name: 'Next picture' })
    await waitFor(() => expect(document.activeElement).toBe(next))
    await userEvent.keyboard('{ArrowRight}')
    expect(dialog.getByText('3 of 4')).toBeTruthy()
    await userEvent.keyboard('{End}')
    expect(dialog.getByText('4 of 4')).toBeTruthy()
    expect(next.getAttribute('aria-disabled')).toBe('true')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(thumb('four')))
  })

  it('leaves the keys of the browser alone, and keeps the focus when a caption leaves', async () => {
    scrolling()
    const [first, ...rest] = pictures
    const link = <a href="/more">More</a>
    render(<Gallery label="Hills" pictures={first ? [{ ...first, caption: link }, ...rest] : []} />)
    await userEvent.click(thumb('one'))
    const dialog = await opened()
    expect(fireEvent.keyDown(dialog.getByRole('list'), { key: 'ArrowRight', altKey: true })).toBe(
      true,
    )
    expect(dialog.getByText('1 of 4')).toBeTruthy()
    dialog.getByRole('link', { name: 'More' }).focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(dialog.getByText('2 of 4')).toBeTruthy()
    expect(document.activeElement).toBe(dialog.getByRole('button', { name: 'Next picture' }))
  })

  it('has the pictures on both sides ready, and no others', async () => {
    render(<Gallery label="Hills" pictures={pictures} />)
    await userEvent.click(thumb('one'))
    await opened()
    const large = [...document.querySelectorAll('[role="dialog"] img')]
    expect(large.map((img) => img.getAttribute('src'))).toEqual(['one-large.jpg', 'two-large.jpg'])
  })

  it('keeps the keyboard inside, and gives it back, with a single picture too', async () => {
    render(<Gallery label="Hills" pictures={pictures.slice(0, 1)} />)
    await userEvent.click(thumb('one'))
    const dialog = await screen.findByRole('dialog', { name: 'Hills' })
    expect(screen.queryByRole('button', { name: 'Next picture' })).toBeNull()
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(thumb('one')))
  })

  it('shows dots in the place of a picture until it is there', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
    const { container } = render(<Gallery pictures={pictures.slice(0, 1)} />)
    expect(container.querySelector('.dw-gallery-wait')).not.toBeNull()
    act(() => {
      fireEvent.load(screen.getByRole('img'))
    })
    expect(container.querySelector('.dw-gallery-wait')).toBeNull()
  })

  it('links to the files in HTML made on a server', () => {
    const html = renderToStaticMarkup(<Gallery pictures={pictures} />)
    expect(html).toContain('href="two-large.jpg"')
    expect(html).toContain('width="300"')
  })

  it('says when there are none', () => {
    render(<Gallery pictures={[]} />)
    expect(screen.getByText('No pictures yet')).toBeTruthy()
  })
})
