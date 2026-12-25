import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { type DiffFile, DiffReview, partsOf } from '.'

const part = (from: number, word: string) =>
  `@@ -${from},3 +${from},3 @@ function ${word}\n top\n-old ${word}\n+new ${word}\n end`
const files: DiffFile[] = [
  {
    path: 'a.ts',
    diff: `diff --git a/a.ts b/a.ts\n--- a/a.ts\n+++ b/a.ts\n${part(1, 'one')}\n${part(20, 'two')}\n`,
  },
  { path: 'b.ts', diff: part(5, 'three') },
]
const ids = files.flatMap((file) => partsOf(file).map(({ id }) => id))
const groups = () => screen.getAllByRole('group')
const names = () => groups().map((group) => group.getAttribute('aria-label'))
const at = () => groups().indexOf(document.activeElement as HTMLElement)
const news = () => screen.getAllByRole('status').at(-1)?.textContent

describe('partsOf', () => {
  it('reads what git writes', () => {
    const [first, second] = partsOf(files[0] as DiffFile)
    expect(first).toMatchObject({ from: 1, to: 3, added: 1, removed: 1, near: 'function one' })
    expect(first?.lines.map(({ text, change, number }) => [text, change, number])).toEqual([
      ['top', undefined, 1],
      ['old one', 'removed', undefined],
      ['new one', 'added', 2],
      ['end', undefined, 3],
    ])
    expect(second?.from).toBe(20)
  })

  it('takes a removed line that looks like the name of a file for a line', () => {
    const [only] = partsOf({ path: 'a.sql', diff: '@@ -1,2 +1 @@\n--- a note\n keep\n' })
    expect(only?.lines.map(({ text }) => text)).toEqual(['-- a note', 'keep'])
  })

  it('loses nothing when the counts in a head are wrong, as a model writes them', () => {
    const parts = partsOf({
      path: 'a',
      diff: '@@ -1,9 +1,1 @@\n one\n+two\n\n+three\n@@ -30 +31,40 @@\n+four\n\\ No newline at end of file',
    })
    expect(parts.map(({ lines }) => lines.map(({ text }) => text))).toEqual([
      ['one', 'two', '', 'three'],
      ['four'],
    ])
  })

  it('leaves out the names of files, also between two parts', () => {
    const names = '--- a/a.ts\n+++ b/a.ts\n'
    const parts = partsOf({ path: 'a', diff: `${names}${part(1, 'x')}\n${names}${part(9, 'y')}` })
    expect(parts.map(({ lines }) => lines.length)).toEqual([4, 4])
  })

  it('keeps the id of a part when lines above it move it, and tells equal parts apart', () => {
    const [before] = partsOf({ path: 'a', diff: part(5, 'x') })
    const [after] = partsOf({ path: 'a', diff: part(50, 'x') })
    expect(after?.id).toBe(before?.id)
    const twice = partsOf({ path: 'a', diff: `${part(5, 'x')}\n${part(50, 'x')}` })
    expect(new Set(twice.map(({ id }) => id)).size).toBe(2)
  })

  it('has one part for a change without places, and one without lines for a file that moved', () => {
    expect(partsOf({ path: 'a', diff: '+one\n-two\n three' })).toMatchObject([
      { from: 1, to: 2, added: 1, removed: 1 },
    ])
    expect(partsOf({ path: 'a', diff: 'similarity index 100%\nrename from b' })).toMatchObject([
      { added: 0, removed: 0, lines: [] },
    ])
    expect(partsOf({ path: 'a', diff: '' })).toHaveLength(1)
  })
})

describe('DiffReview', () => {
  it('says what each part is, and how far the review is', () => {
    render(<DiffReview files={files} />)
    expect(names()).toEqual([
      'a.ts, part 1 of 2, Lines 1 to 3, 1 added, 1 removed, not decided',
      'a.ts, part 2 of 2, Lines 20 to 22, 1 added, 1 removed, not decided',
      'b.ts, part 1 of 1, Lines 5 to 7, 1 added, 1 removed, not decided',
    ])
    expect(screen.getByText('0 of 3 decided')).toBeTruthy()
    const [first] = groups()
    if (!first) throw new Error('no part')
    expect(within(first).getByRole('deletion').textContent).toBe('old one\n')
    expect(within(first).getByRole('insertion').getAttribute('data-number')).toBe('2')
  })

  it('goes through the parts with the keyboard, and decides', async () => {
    const onDecisionsChange = vi.fn()
    render(<DiffReview files={files} onDecisionsChange={onDecisionsChange} />)
    expect(groups().map((group) => group.tabIndex)).toEqual([0, -1, -1])
    groups()[0]?.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(at()).toBe(1)
    await userEvent.keyboard('a')
    expect(onDecisionsChange).toHaveBeenLastCalledWith({ [ids[1] ?? '']: 'accepted' })
    expect(at()).toBe(2)
    expect(news()).toBe('Accepted. 1 of 3 decided')
    await userEvent.keyboard('r')
    // Nothing is left after it, so it stays.
    expect(at()).toBe(2)
    expect(names()[2]).toMatch(/Refused$/)
    await userEvent.keyboard('u')
    expect(names()[2]).toMatch(/not decided$/)
    await userEvent.keyboard('{Home}')
    expect(at()).toBe(0)
    expect(groups().map((group) => group.tabIndex)).toEqual([0, -1, -1])
  })

  it('leaves the shortcuts of the browser alone', async () => {
    const onDecisionsChange = vi.fn()
    render(<DiffReview files={files} onDecisionsChange={onDecisionsChange} />)
    groups()[0]?.focus()
    await userEvent.keyboard('{Control>}a{/Control}{Meta>}r{/Meta}')
    expect(onDecisionsChange).not.toHaveBeenCalled()
  })

  it('keeps the focus on the part whose button was pressed', async () => {
    render(<DiffReview files={files} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'Refuse' })[1] ?? document.body)
    expect(at()).toBe(1)
    expect(names()[1]).toMatch(/Refused$/)
  })

  it('decides a file, and then the rest, without what was decided before', async () => {
    const onDecide = vi.fn()
    render(
      <DiffReview
        files={files}
        defaultDecisions={{ [ids[0] ?? '']: 'refused' }}
        onDecide={onDecide}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Accept file: a.ts' }))
    expect(onDecide).toHaveBeenCalledTimes(1)
    const [choice] = onDecide.mock.calls[0] ?? []
    expect(choice.file).toBe(files[0])
    expect(choice.parts.map(({ id }: { id: string }) => id)).toEqual([ids[1]])
    await userEvent.click(screen.getByRole('button', { name: 'Accept the rest' }))
    expect(onDecide).toHaveBeenCalledTimes(2)
    expect(screen.getByText('2 accepted, 1 refused')).toBeTruthy()
  })

  it('opens a part again when it could not be saved', async () => {
    let refuse = (_: Error) => {}
    const onDecide = () =>
      new Promise((_, reject) => {
        refuse = reject
      })
    const onDecideError = vi.fn()
    const onDecisionsChange = vi.fn()
    render(
      <DiffReview
        files={files}
        onDecide={onDecide}
        onDecideError={onDecideError}
        onDecisionsChange={onDecisionsChange}
      />,
    )
    groups()[0]?.focus()
    await userEvent.keyboard('a')
    expect(names()[0]).toMatch(/Saving$/)
    await act(async () => refuse(new Error('offline')))
    expect(names()[0]).toMatch(/Not saved$/)
    expect(onDecisionsChange).toHaveBeenLastCalledWith({})
    expect(onDecideError).toHaveBeenCalledTimes(1)
    expect(news()).toBe('Not saved')
  })

  it('keeps a decision that could not be taken back', async () => {
    const onDecide = ({ decision }: { decision: string | null }) =>
      decision === null ? Promise.reject(new Error('offline')) : undefined
    render(<DiffReview files={files} onDecide={onDecide} onDecideError={() => {}} />)
    await userEvent.click(screen.getAllByRole('button', { name: 'Accept' })[0] ?? document.body)
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
    expect(names()[0]).toMatch(/Not saved$/)
    expect(groups()[0]?.dataset.decision).toBe('accepted')
  })

  it('goes by the decisions of the page', async () => {
    const { rerender } = render(<DiffReview files={files} decisions={{}} />)
    groups()[0]?.focus()
    await userEvent.keyboard('a')
    expect(names()[0]).toMatch(/not decided$/)
    rerender(<DiffReview files={files} decisions={{ [ids[0] ?? '']: 'accepted' }} />)
    expect(names()[0]).toMatch(/Accepted$/)
  })

  it('folds a file, and the keyboard passes it', async () => {
    render(<DiffReview files={files} />)
    await userEvent.click(screen.getByRole('button', { name: 'a.ts' }))
    expect(groups()).toHaveLength(1)
    expect(groups()[0]?.tabIndex).toBe(0)
  })

  it('only shows when it is disabled, and says when there is nothing', async () => {
    const onDecide = vi.fn()
    const { rerender } = render(<DiffReview files={files} onDecide={onDecide} disabled />)
    groups()[0]?.focus()
    await userEvent.keyboard('a{ArrowDown}')
    expect(onDecide).not.toHaveBeenCalled()
    expect(at()).toBe(1)
    expect(screen.queryByRole('button', { name: /Accept/ })).toBeNull()
    rerender(<DiffReview files={[]} />)
    expect(screen.getByText('No changes')).toBeTruthy()
  })
})
