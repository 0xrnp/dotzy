import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { descriptionOf } from '../test/description'
import { FileUpload, type UploadTask } from '.'
import { isAccepted } from './files'

const file = (name: string, size = 4, type = 'text/plain') =>
  new File([new Uint8Array(size)], name, { type })

function server() {
  const calls: (UploadTask & { name: string; done: () => void; fail: () => void })[] = []
  const upload = vi.fn(
    (sent: File, task: UploadTask) =>
      new Promise<void>((resolve, reject) => {
        calls.push({ ...task, name: sent.name, done: resolve, fail: () => reject(new Error('no')) })
      }),
  )
  return { upload, calls }
}

const input = () => {
  const found = document.querySelector<HTMLInputElement>('input[type="file"]')
  if (!found) throw new Error('no file input')
  return found
}
const choose = (...files: File[]) => userEvent.upload(input(), files)
const drop = (...files: File[]) =>
  fireEvent.drop(screen.getByRole('button', { name: /Choose files/ }), {
    dataTransfer: { types: ['Files'], files },
  })
const rows = () => screen.queryAllByRole('listitem').map((row) => row.textContent)
const button = (name: string) => screen.getByRole('button', { name })

afterEach(cleanup)

describe('FileUpload', () => {
  it('runs at most 3 at a time and starts the next as one ends', async () => {
    const { upload, calls } = server()
    render(<FileUpload label="Files" upload={upload} multiple />)
    await choose(...['a', 'b', 'c', 'd', 'e'].map((n) => file(n)))
    expect(upload).toHaveBeenCalledTimes(3)
    expect(screen.getAllByText('waiting')).toHaveLength(2)
    act(() => calls[0]?.report(0.4))
    expect(screen.getByText('uploading, 40%')).toBeTruthy()
    await act(async () => calls[0]?.done())
    expect(calls.map((c) => c.name)).toEqual(['a', 'b', 'c', 'd'])
    expect(screen.getByRole('status').textContent).toBe('a uploaded')
  })

  it('cancels through the signal, frees the slot, and retries', async () => {
    const { upload, calls } = server()
    const onFilesChange = vi.fn()
    render(<FileUpload label="Files" upload={upload} multiple onFilesChange={onFilesChange} />)
    await choose(...['a', 'b', 'c', 'd'].map((n) => file(n)))
    button('Cancel a').focus()
    await userEvent.keyboard('{Enter}')
    expect(calls[0]?.signal.aborted).toBe(true)
    expect(calls[3]?.name).toBe('d')
    expect(document.activeElement).toBe(button('Retry a'))
    // A late answer from the cancelled upload changes nothing.
    await act(async () => calls[0]?.done())
    expect(rows()[0]).toContain('cancelled')

    await userEvent.keyboard('{Enter}')
    expect(rows()[0]).toContain('waiting')
    await act(async () => calls[1]?.done())
    expect(calls[4]?.name).toBe('a')
    expect(onFilesChange.mock.lastCall?.[0].map((e: { status: string }) => e.status)).toEqual([
      'uploading',
      'done',
      'uploading',
      'uploading',
    ])
  })

  it('says when an upload fails, and can try it again', async () => {
    const { upload, calls } = server()
    const onUploadError = vi.fn()
    render(<FileUpload label="Files" upload={upload} onUploadError={onUploadError} />)
    await choose(file('a'))
    await act(async () => calls[0]?.fail())
    expect(rows()[0]).toContain('failed')
    expect(onUploadError).toHaveBeenCalledTimes(1)
    await userEvent.click(button('Retry a'))
    expect(upload).toHaveBeenCalledTimes(2)
    await act(async () => calls[1]?.done())
    await userEvent.click(button('Remove a'))
    expect(rows()).toEqual([])
    expect(document.activeElement).toBe(button('Files Choose files or drop them here'))
  })

  it('refuses the wrong type and size, on drop too, and never uploads them', () => {
    const { upload } = server()
    render(<FileUpload label="Files" upload={upload} accept=".pdf,image/*" maxSize={10} multiple />)
    drop(
      file('virus.exe', 4, 'application/x-msdownload'),
      file('big.pdf', 11, 'application/pdf'),
      file('ok.PDF', 4, ''),
      file('photo', 4, 'image/png'),
    )
    expect(upload.mock.calls.map(([sent]) => sent.name)).toEqual(['ok.PDF', 'photo'])
    expect(screen.getByRole('status').textContent).toContain(
      'virus.exe, this type of file is not allowed',
    )
    expect(screen.getByRole('status').textContent).toContain('big.pdf, larger than 10 bytes')
  })

  it('keeps to maxFiles, keeps same names apart, and replaces a single file', async () => {
    const { upload, calls } = server()
    const { unmount } = render(<FileUpload label="Files" upload={upload} maxFiles={2} multiple />)
    await choose(file('a'), file('a'), file('b'))
    expect(screen.getAllByRole('button', { name: 'Cancel a' })).toHaveLength(2)
    expect(screen.getByRole('status').textContent).toContain('b, over 2 files')
    unmount()

    render(<FileUpload label="Files" upload={upload} />)
    drop(file('first'), file('second'))
    expect(screen.getByRole('status').textContent).toContain('second, only one file is allowed')
    drop(file('third'))
    expect(calls.at(-2)?.signal.aborted).toBe(true)
    await waitFor(() => expect(rows()).toHaveLength(1))
    expect(rows()[0]).toContain('third')
  })

  it('aborts everything when it is removed', async () => {
    const { upload, calls } = server()
    const { unmount } = render(<FileUpload label="Files" upload={upload} multiple />)
    await choose(file('a'), file('b'), file('c'), file('d'))
    unmount()
    expect(calls.map((c) => c.signal.aborted)).toEqual([true, true, true])
    expect(upload).toHaveBeenCalledTimes(3)
  })

  it('reads accept the way a file input does', () => {
    expect(isAccepted(file('a.csv', 1, 'text/csv'), 'text/csv')).toBe(true)
    expect(isAccepted(file('a.csv', 1, 'text/csv'), ' .CSV ')).toBe(true)
    expect(isAccepted(file('a.csv', 1, 'text/csv'), 'image/*')).toBe(false)
    expect(isAccepted(file('a.csv'), undefined)).toBe(true)
  })

  it('is described by its help text, or by the error in its place', () => {
    const { upload } = server()
    const shared = {
      label: 'Files',
      upload,
      description: 'PDF only.',
      'aria-describedby': 'policy',
    }
    const { rerender } = render(
      <>
        <p id="policy">Policy 4.</p>
        <FileUpload {...shared} />
      </>,
    )
    const choice = () =>
      screen.getByRole('button', { name: 'Files Choose files or drop them here' })
    expect(descriptionOf(choice())).toBe('Policy 4. PDF only.')
    rerender(
      <>
        <p id="policy">Policy 4.</p>
        <FileUpload {...shared} error="Add a file." />
      </>,
    )
    expect(descriptionOf(choice())).toBe('Policy 4. Add a file.')
    rerender(<FileUpload label="Files" upload={upload} error="Add a file." disabled />)
    expect(screen.queryByText('Add a file.')).toBeNull()
  })
})
