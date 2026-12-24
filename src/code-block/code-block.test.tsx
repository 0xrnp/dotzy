import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CodeBlock } from '.'

const lines = (container: HTMLElement) => [
  ...container.querySelectorAll<HTMLElement>('.ww-snippet-line'),
]
const change = ' const a = 1\n-const b = 2\n+const b = 3\n+const c = 4\n done()\n'

afterEach(() => vi.restoreAllMocks())

describe('CodeBlock', () => {
  it('shows the code as it is, with nothing added to it', () => {
    const code = 'if (a) {\n\n\treturn b\n}'
    const { container } = render(<CodeBlock code={code} lineNumbers highlightLines={[3]} />)
    expect(container.querySelector('pre')?.textContent).toBe(code)
    expect(lines(container).map((line) => line.dataset.number)).toEqual(['1', '2', '3', '4'])
    expect(screen.getByText('return b').closest('mark')).toBeTruthy()
  })

  it('cuts tokens that run over many lines', () => {
    const { container } = render(
      <CodeBlock
        code={'/* one\n two */ x'}
        highlight={() => [
          { text: '/* one\n two */', kind: 'comment' },
          { text: ' x', kind: 'plain' },
        ]}
      />,
    )
    const kinds = lines(container).map((line) =>
      [...line.children].map((piece) => [piece.getAttribute('data-kind'), piece.textContent]),
    )
    expect(kinds).toEqual([
      [['comment', '/* one']],
      [
        ['comment', ' two */'],
        ['plain', ' x'],
      ],
    ])
  })

  it('marks a change by element and sign, and keeps the signs out of the text', () => {
    const highlight = vi.fn((text: string) => [{ text, kind: 'plain' }])
    const { container } = render(<CodeBlock code={change} diff lineNumbers highlight={highlight} />)
    expect(highlight).toHaveBeenCalledWith(
      'const a = 1\nconst b = 2\nconst b = 3\nconst c = 4\ndone()',
    )
    expect(
      lines(container).map((line) => [
        line.tagName,
        line.dataset.sign,
        line.dataset.number,
        line.textContent,
      ]),
    ).toEqual([
      ['SPAN', ' ', '1', 'const a = 1'],
      ['DEL', '−', '', 'const b = 2'],
      ['INS', '+', '2', 'const b = 3'],
      ['INS', '+', '3', 'const c = 4'],
      ['SPAN', ' ', '4', 'done()'],
    ])
  })

  it('copies the code and says so', async () => {
    const user = userEvent.setup()
    render(<CodeBlock code={'a\nb\n'} />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Copied'))
    expect(await navigator.clipboard.readText()).toBe('a\nb')
  })

  it('copies a change as the code that comes out of it', async () => {
    const user = userEvent.setup()
    render(<CodeBlock code={change} diff />)
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Copied'))
    expect(await navigator.clipboard.readText()).toBe(
      'const a = 1\nconst b = 3\nconst c = 4\ndone()',
    )
  })

  it('says when it could not copy', async () => {
    const user = userEvent.setup()
    render(<CodeBlock code="a" />)
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('not allowed'))
    await user.click(screen.getByRole('button', { name: 'Copy' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Could not copy'))
  })
})
