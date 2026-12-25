import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type CentreNotification, NotificationCentre, type NotificationCentreProps } from '.'

const at = (day: number, hour: number) => new Date(2026, 11, day, hour)
const some: CentreNotification[] = [
  { id: 'old', title: 'Version 2 is out', date: at(20, 9), read: true, kind: 'builds' },
  { id: 'new', title: 'The build broke', date: at(25, 9), signal: 'failed', kind: 'builds' },
  { id: 'letter', title: 'Ines wrote', date: at(24, 22), kind: 'people' },
]
const Centre = (props: Partial<NotificationCentreProps>) => (
  <NotificationCentre items={some} locale="en-GB" {...props} />
)
const bell = () => screen.getByRole('button', { name: /^Notifications/ })
const titles = () =>
  screen.queryAllByRole('listitem').map((row) => row.querySelector('.dz-centre-title')?.textContent)
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))

beforeEach(() => {
  vi.setSystemTime(at(25, 12))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('NotificationCentre', () => {
  it('says how many are unread, and lists them by day with the newest first', async () => {
    render(<Centre />)
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 2 unread')
    await userEvent.click(bell())
    expect(screen.getAllByRole('heading').map(({ textContent }) => textContent)).toEqual([
      'today',
      'yesterday',
      'Sunday 20 December',
    ])
    expect(titles()).toEqual([
      'Unread: Failed: The build broke',
      'Unread: Ines wrote',
      'Version 2 is out',
    ])
  })

  it('keeps what is read by itself, one by one and all at once', async () => {
    const onReadChange = vi.fn()
    render(<Centre onReadChange={onReadChange} />)
    await userEvent.click(bell())
    const [first] = screen.getAllByRole('button', { name: 'Mark as read' })
    if (first) await userEvent.click(first)
    expect(onReadChange).toHaveBeenLastCalledWith(['new'], true)
    expect(document.querySelector('.dz-bell')?.getAttribute('aria-label')).toContain('1 unread')
    await press('Mark all as read')
    expect(onReadChange).toHaveBeenLastCalledWith(['letter'], true)
    expect(document.querySelector('.dz-bell')?.getAttribute('aria-label')).toBe('Notifications')
  })

  it('leaves it to a page that says what is read', async () => {
    render(<Centre items={[{ id: 'a', title: 'One', date: at(25, 9), read: false }]} defaultOpen />)
    await press('Mark all as read')
    expect(titles()).toEqual(['Unread: One'])
  })

  it('filters, and does not take away what was just read', async () => {
    render(<Centre defaultOpen filters={[{ value: 'people', label: 'People' }]} />)
    await userEvent.click(screen.getByRole('radio', { name: 'Unread' }))
    expect(titles()).toHaveLength(2)
    const [first] = screen.getAllByRole('button', { name: 'Mark as read' })
    if (first) await userEvent.click(first)
    expect(titles()).toEqual(['Failed: The build broke', 'Unread: Ines wrote'])
    await userEvent.click(screen.getByRole('radio', { name: 'People' }))
    expect(titles()).toEqual(['Unread: Ines wrote'])
  })

  it('reads a new one out once, and not the older ones that were fetched', async () => {
    const { rerender } = render(<Centre />)
    const said = () => screen.getByRole('status').textContent
    expect(said()).toBe('')
    const more = [...some, { id: 'first', title: 'The very first', date: at(1, 9) }]
    rerender(<Centre items={more} />)
    expect(said()).toBe('')
    const now = [...more, { id: 'ferry', title: 'The ferry is here', date: at(25, 11) }]
    rerender(<Centre items={now} />)
    expect(said()).toBe('New notification: The ferry is here')
    const words = screen.getByRole('status').firstChild
    rerender(<Centre items={[...now]} />)
    expect(screen.getByRole('status').firstChild).toBe(words)
    rerender(
      <Centre items={[...now, { id: 'x', title: 'x', date: at(25, 12) }]} announce={false} />,
    )
    expect(said()).toBe('')
  })

  it('tells of the first one in an empty list, but not of a list that was on its way', () => {
    const { rerender, unmount } = render(<Centre items={[]} />)
    rerender(<Centre items={some.slice(1, 2)} />)
    expect(screen.getByRole('status').textContent).toContain('The build broke')
    unmount()
    const next = render(<Centre items={[]} loading />)
    next.rerender(<Centre items={some} />)
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('marks what is pressed as read, and closes', async () => {
    const onItemPress = vi.fn()
    render(<Centre defaultOpen onItemPress={onItemPress} />)
    await press(/The build broke/)
    expect(onItemPress.mock.calls[0]?.[0].id).toBe('new')
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(bell().getAttribute('aria-label')).toBe('Notifications, 1 unread')
  })

  it('works on an action until it is done, and leaves it unread when that fails', async () => {
    let fail = (_: unknown) => {}
    const onPress = () => new Promise((_, no) => (fail = no))
    const global = vi.fn()
    vi.stubGlobal('reportError', global)
    render(
      <Centre
        defaultOpen
        items={[{ id: 'a', title: 'One', date: at(25, 9), actions: [{ label: 'again', onPress }] }]}
      />,
    )
    await press('again')
    expect(screen.getByRole('button', { name: 'again' }).getAttribute('aria-busy')).toBe('true')
    await act(async () => fail(new Error('no')))
    expect(global).toHaveBeenCalledTimes(1)
    expect(titles()).toEqual(['Unread: One'])
    vi.unstubAllGlobals()
  })

  it('goes from one to the next with the arrow keys', async () => {
    render(<Centre defaultOpen onItemPress={() => {}} />)
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('All'))
    act(() => screen.getByRole('button', { name: /The build broke/ }).focus())
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement?.textContent).toContain('Ines wrote')
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(document.activeElement?.textContent).toContain('The build broke')
  })

  it('shows that it loads, that it failed, and that there is nothing', async () => {
    const onRetry = vi.fn()
    const { rerender } = render(<Centre items={[]} loading defaultOpen />)
    const popup = within(screen.getByRole('dialog', { name: 'Notifications' }))
    expect(popup.getByText('Loading notifications')).toBeTruthy()
    rerender(<Centre items={[]} error="No answer" onRetry={onRetry} defaultOpen />)
    expect(popup.getByRole('alert').textContent).toBe('No answer')
    await press('Try again')
    expect(onRetry).toHaveBeenCalledTimes(1)
    rerender(<Centre items={[]} defaultOpen />)
    expect(popup.getByRole('heading').textContent).toBe('Nothing has happened yet')
  })

  it('fetches older ones, and can be asked again after a failure', async () => {
    const onLoadMore = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce(1)
    render(<Centre defaultOpen hasMore onLoadMore={onLoadMore} />)
    await press('Show older ones')
    await press('Not loaded, try again')
    expect(onLoadMore).toHaveBeenCalledTimes(2)
  })

  it('lives with dates that are none and ids that come twice', () => {
    const quiet = vi.spyOn(console, 'error')
    render(
      <Centre
        defaultOpen
        items={[
          { id: 'a', title: 'One', date: 'soon' },
          { id: 'a', title: 'Two', date: Number.NaN },
          { id: 'b', title: 'Three', date: at(25, 9).toISOString() },
        ]}
      />,
    )
    expect(titles()).toEqual(['Unread: Three', 'Unread: One', 'Unread: Two'])
    expect(screen.getAllByRole('heading').at(-1)?.textContent).toBe('Without a date')
    expect(quiet).not.toHaveBeenCalled()
    quiet.mockRestore()
  })
})
