import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Subscribe } from '.'

const field = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Your email address' })

describe('Subscribe', () => {
  it('works on Enter, says that it is done, and takes the focus there', async () => {
    let finish = () => {}
    const join = vi.fn(
      (_email: string, _task: { signal: AbortSignal }) =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    render(<Subscribe onSubscribe={join} />)
    await userEvent.type(field(), ' ana@post.example {Enter}')
    expect(join).toHaveBeenCalledTimes(1)
    expect(join.mock.lastCall?.[0]).toBe('ana@post.example')
    expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true')
    finish()
    const message = await screen.findByText(/on its way to ana@post.example/)
    await waitFor(() => expect(document.activeElement?.contains(message)).toBe(true))
  })

  it('leaves the focus of someone who went on while it worked', async () => {
    let finish = () => {}
    const join = () => new Promise<void>((resolve) => (finish = resolve))
    render(
      <>
        <Subscribe onSubscribe={join} />
        <button type="button">elsewhere</button>
      </>,
    )
    await userEvent.type(field(), 'ana@post.example{Enter}')
    const elsewhere = screen.getByRole('button', { name: 'elsewhere' })
    elsewhere.focus()
    finish()
    await screen.findByText(/on its way/)
    expect(document.activeElement).toBe(elsewhere)
  })

  it('keeps what was typed after a failure, says what went wrong, and can try again', async () => {
    const join = vi.fn().mockRejectedValueOnce(new Error('full')).mockResolvedValueOnce(undefined)
    render(
      <Subscribe
        onSubscribe={join}
        failedText={(error) => `The list is ${error instanceof Error ? error.message : 'gone'}`}
      />,
    )
    await userEvent.type(field(), 'ana@post.example')
    await userEvent.click(screen.getByRole('button', { name: 'Subscribe' }))
    await screen.findByText('The list is full')
    expect(field().value).toBe('ana@post.example')
    expect(field().getAttribute('aria-invalid')).toBe('true')
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByText(/on its way/)
  })

  it('asks for an address that can be one, before it does anything', async () => {
    const join = vi.fn()
    render(<Subscribe onSubscribe={join} />)
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByText('Fill in your address first')).toBeTruthy()
    expect(document.activeElement).toBe(field())
    await userEvent.type(field(), 'ana{Enter}')
    expect(screen.getByText('An address looks like ana@post.example')).toBeTruthy()
    expect(join).not.toHaveBeenCalled()
  })

  it('stops the work when it is removed', async () => {
    const join = vi.fn((_: string, _task: { signal: AbortSignal }) => new Promise(() => {}))
    const { unmount } = render(<Subscribe onSubscribe={join} />)
    await userEvent.type(field(), 'ana@post.example{Enter}')
    unmount()
    expect(join.mock.lastCall?.[1].signal.aborted).toBe(true)
  })

  it('is a plain form in HTML made on a server', () => {
    const html = renderToStaticMarkup(<Subscribe action="/join" onSubscribe={async () => {}} />)
    expect(html).toMatch(/<form[^>]*method="post"/)
    expect(html).toContain('action="/join"')
    expect(html).toContain('name="email"')
    expect(html).toContain('type="submit"')
    expect(html).not.toContain('disabled')
    expect(renderToStaticMarkup(<Subscribe onSubscribe={async () => {}} />)).toContain('disabled')
  })
})
