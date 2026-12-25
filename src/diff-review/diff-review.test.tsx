import { act, fireEvent, render, screen, within } from '@testing-library/react'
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
/** A press in the first moment does not count, because nobody has read the part by then. */
const glance = () => act(() => new Promise((resolve) => setTimeout(resolve, 340)))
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

  const shown = (diff: string, path = 'a') =>
    partsOf({ path, diff }).map(({ lines }) =>
      lines.map(({ change, text }) => `${change?.charAt(0) ?? ' '} ${text}`),
    )
  const notes = (diff: string, path = 'a', was?: string) =>
    partsOf({ path, diff, was }).map(({ notes }) => notes)

  it('shows changed lines that look like the names of files', () => {
    const pair = '--- old\n+++ admin = true;'
    const lines = ['r -- old', 'a ++ admin = true;']
    // The counts in the head say that they belong to the part.
    expect(shown(`@@ -1,2 +1,2 @@\n keep\n${pair}\n@@ -9 +9 @@\n-a\n+b`)).toEqual([
      ['  keep', ...lines],
      ['r a', 'a b'],
    ])
    // Names are followed by a part, and nothing follows here.
    expect(shown(`@@ -1 +1 @@\n keep\n${pair}`)).toEqual([['  keep', ...lines]])
    expect(shown(`+one\n${pair}\n-two`)).toEqual([['a one', ...lines, 'r two']])
  })

  it('shows names that are not those of the file', () => {
    const names = '--- a/a\n+++ b/secret.ts\n'
    const other = [{ kind: 'other', text: '+++ b/secret.ts' }]
    expect(notes(`${names}${part(1, 'x')}`)).toEqual([other])
    expect(notes(`${part(1, 'x')}\n${names}${part(9, 'y')}`)).toEqual([[], other])
    expect(notes(`diff --git a/a b/a\ndiff --git a/z b/z\n${part(9, 'y')}`)).toEqual([
      [{ kind: 'other', text: 'diff --git a/z b/z' }],
    ])
  })

  it.each([
    ['src/a b.ts', 'a/src/a b.ts', 'b/src/a b.ts'],
    ['/home/me/src/a.ts', 'a/src/a.ts', 'b/src/a.ts'],
    ['é.ts', '"a/\\303\\251.ts"', '"b/\\303\\251.ts"'],
    ['./a.ts', 'a.ts\t2026-01-01', 'a.ts\t2026-01-02'],
  ])('knows the names of %s as git and others write them', (path, before, after) => {
    const head = `diff --git ${before.split('\t')[0]} ${after.split('\t')[0]}\nindex 1..2 100644`
    expect(notes(`${head}\n--- ${before}\n+++ ${after}\n${part(1, 'x')}`, path)).toEqual([[]])
  })

  it('keeps what stands before the lines: a mode, a new, moved, deleted or binary file', () => {
    const git = 'diff --git a/a b/a\n'
    const mode = [{ kind: 'mode', from: '100644', to: '100755' }]
    expect(notes(`${git}old mode 100644\nnew mode 100755`)).toEqual([mode])
    expect(
      notes(`${git}old mode 100644\nnew mode 100755\n--- a/a\n+++ b/a\n@@ -1 +1 @@\n-a\n+b`),
    ).toEqual([mode])
    expect(notes('new file mode 120000\n--- /dev/null\n+++ b/a\n@@ -0,0 +1 @@\n+a')).toEqual([
      [{ kind: 'new', mode: '120000' }],
    ])
    expect(notes('deleted file mode 100644\n--- a/a\n+++ /dev/null\n@@ -1 +0,0 @@\n-a')).toEqual([
      [{ kind: 'deleted' }],
    ])
    expect(notes('--- a/a\n+++ /dev/null\n@@ -1 +0,0 @@\n-a')).toEqual([[{ kind: 'deleted' }]])
    expect(notes('similarity index 100%\nrename from b\nrename to a')).toEqual([
      [{ kind: 'moved', from: 'b' }],
    ])
    expect(notes('similarity index 100%\nrename from b\nrename to a', 'a', 'b')).toEqual([[]])
    expect(notes(`${git}index 1..2\nBinary files a/a and b/a differ`)).toEqual([
      [{ kind: 'binary' }],
    ])
    expect(notes(`Do it\n${part(1, 'x')}`)).toEqual([[{ kind: 'other', text: 'Do it' }]])
  })

  it('keeps what a line of the head says beside a name or a time', () => {
    const other = (diff: string) =>
      notes(diff)
        .flat()
        .flatMap((note) => ('text' in note ? [note.text] : []))
    const lines = '@@ -1 +1 @@\n-a\n+b'
    expect(other(`--- a/a\n+++ b/a\tsteal()\n${lines}`)).toEqual(['+++ b/a\tsteal()'])
    expect(
      other(`--- a/a\t2026-11-02 10:00:00.5 +0530\n+++ b/a\tMon Nov 2 10:00:00 2026\n${lines}`),
    ).toEqual([])
    const [binary] = partsOf({ path: 'a', diff: 'Binary files a/a and b/a differ\nsteal()' })
    expect(binary?.lines.map(({ text }) => text)).toEqual(['steal()'])
    expect(other('GIT binary patch\nliteral 5\nMcmZQzfB*mg')).toEqual([])
  })

  it('keeps what stands after the last line of a part', () => {
    const diff = `${part(1, 'x')}\ndiff --git a/z b/z\nold mode 100644\nnew mode 100755`
    expect(notes(diff)).toEqual([
      [],
      [
        { kind: 'other', text: 'diff --git a/z b/z' },
        { kind: 'mode', from: '100644', to: '100755' },
      ],
    ])
  })

  it('shows a line without a sign as it is', () => {
    const [only] = partsOf({ path: 'a', diff: '@@ -1,2 +1,3 @@\n keep\n\tforgot the sign\n+x' })
    expect(only?.lines).toMatchObject([
      { text: 'keep', number: 1 },
      { text: '\tforgot the sign', number: 2, unsigned: true },
      { text: 'x', number: 3, change: 'added' },
    ])
    // Everything that is in it is there to be read, also when nothing of it is a change.
    expect(shown('just words')).toEqual([['  just words']])
  })

  it('keeps how a line ends, and whether the file ends with a line break', () => {
    const [ends] = partsOf({ path: 'a', diff: '@@ -1 +1 @@\n-a\r\n+a\n' })
    expect(ends?.lines).toMatchObject([{ text: 'a', cr: true }, { text: 'a' }])
    expect(ends?.lines[1]).not.toHaveProperty('cr')
    const [last] = partsOf({
      path: 'a',
      diff: '@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+a',
    })
    expect(last?.lines).toMatchObject([{ text: 'a', last: true }, { text: 'a' }])
    expect(last?.lines[1]).not.toHaveProperty('last')
    // Someone sent all of it with these ends, so they say nothing about the file.
    const [sent] = partsOf({ path: 'a', diff: '@@ -1 +1 @@\r\n-a\r\n+b\r\n' })
    expect(sent?.lines.some((line) => 'cr' in line)).toBe(false)
  })

  it('never gives two changes the same id', () => {
    const id = (diff: string) => partsOf({ path: 'a', diff })[0]?.id
    // These two had the same short sum.
    expect(id('+steal() // fprzabgn')).not.toBe(id('+safe() // lnwstiet'))
    expect(id('@@ -1 +1 @@ isGuest\n+x')).not.toBe(id('@@ -1 +1 @@ isAdmin\n+x'))
    expect(id('old mode 1\nnew mode 2')).not.toBe(id('old mode 1\nnew mode 3'))
    expect(id('@@ -1 +1 @@\n-a\r\n+a')).not.toBe(id('@@ -1 +1 @@\n-a\n+a'))
  })

  it('has other ids once the number of equal parts is another', () => {
    const ids = (count: number) =>
      partsOf({
        path: 'a',
        diff: Array.from({ length: count }, (_, i) => part(i * 9 + 1, 'x')).join('\n'),
      }).map(({ id }) => id)
    const all = [...ids(1), ...ids(2), ...ids(3)]
    expect(new Set(all).size).toBe(6)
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
    await glance()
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
    await glance()
    await userEvent.click(screen.getByRole('button', { name: 'Accept file: a.ts' }))
    expect(onDecide).toHaveBeenCalledTimes(1)
    const [choice] = onDecide.mock.calls[0] ?? []
    expect(choice.file).toBe(files[0])
    expect(choice.parts.map(({ id }: { id: string }) => id)).toEqual([ids[1]])
    await glance()
    await userEvent.click(screen.getByRole('button', { name: 'Accept the rest (1)' }))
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
    await glance()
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

  it('accepts one part for a key that is held, and never the same part twice', async () => {
    const onDecide = vi.fn()
    render(<DiffReview files={files} onDecide={onDecide} />)
    groups()[0]?.focus()
    const press = (key: string, repeat: boolean) =>
      act(async () => {
        if (document.activeElement) fireEvent.keyDown(document.activeElement, { key, repeat })
      })
    await press('a', false)
    for (let i = 0; i < 5; i++) await press('a', true)
    expect(onDecide).toHaveBeenCalledTimes(1)
    await userEvent.keyboard('{Home}aaa')
    expect(onDecide).toHaveBeenCalledTimes(1)
    // Another answer is one, and so is the first again after that.
    await userEvent.keyboard('r{Home}a')
    expect(onDecide.mock.calls.map(([choice]) => choice.decision)).toEqual([
      'accepted',
      'refused',
      'accepted',
    ])
  })

  it('takes no key and no button for a part that is being saved', async () => {
    const onDecide = vi.fn(() => new Promise(() => {}))
    render(<DiffReview files={files} onDecide={onDecide} />)
    await glance()
    groups()[0]?.focus()
    await userEvent.keyboard('a{Home}ru')
    expect(onDecide).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Accept the rest (2)' }))
    expect(onDecide).toHaveBeenCalledTimes(3)
  })

  it('leaves out what is being saved from the rest, also when the page has not kept it', async () => {
    const onDecide = vi.fn(() => new Promise(() => {}))
    render(<DiffReview files={files} decisions={{}} onDecide={onDecide} />)
    await glance()
    groups()[0]?.focus()
    await userEvent.keyboard('a')
    await userEvent.click(screen.getByRole('button', { name: 'Accept the rest (2)' }))
    const parts = onDecide.mock.calls.flatMap(([choice]: { parts: { id: string }[] }[]) =>
      choice?.parts.map(({ id }) => id),
    )
    expect(parts).toEqual(ids)
  })

  it('goes by the last answer, also when an older one fails after it', async () => {
    const fails: ((error: Error) => void)[] = []
    const onDecideError = vi.fn()
    const onDecisionsChange = vi.fn()
    const { unmount } = render(
      <DiffReview
        files={files}
        onDecide={() => new Promise((_, reject) => fails.push(reject))}
        onDecideError={onDecideError}
        onDecisionsChange={onDecisionsChange}
      />,
    )
    const [first] = groups()
    if (!first) throw new Error('no part')
    // Two keys can come before the page is drawn again.
    act(() => {
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }))
      first.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }))
    })
    expect(fails).toHaveLength(2)
    await act(async () => fails[0]?.(new Error('offline')))
    expect(onDecideError).toHaveBeenCalledTimes(1)
    expect(names()[0]).toMatch(/Saving$/)
    expect(onDecisionsChange).toHaveBeenLastCalledWith({ [ids[0] ?? '']: 'refused' })
    // Nothing is taken back on a page that has gone, but the page hears of it.
    unmount()
    await act(async () => fails[1]?.(new Error('offline')))
    expect(onDecideError).toHaveBeenCalledTimes(2)
    expect(onDecisionsChange).toHaveBeenCalledTimes(2)
  })

  it('counts a double click once, though the next part comes to its place', async () => {
    const onDecide = vi.fn()
    const { rerender } = render(<DiffReview files={files} onDecide={onDecide} />)
    await glance()
    const accept = () => screen.getAllByRole('button', { name: 'Accept' })[0] ?? document.body
    fireEvent.click(accept(), { detail: 1 })
    // The page takes away what is decided.
    rerender(<DiffReview files={files.slice(1)} onDecide={onDecide} />)
    fireEvent.click(accept(), { detail: 2 })
    fireEvent.click(accept(), { detail: 1 })
    expect(onDecide).toHaveBeenCalledTimes(1)
    await glance()
    fireEvent.click(accept(), { detail: 1 })
    expect(onDecide).toHaveBeenCalledTimes(2)
  })

  it('says how many the rest are, and names the folded files among them', async () => {
    render(<DiffReview files={files} />)
    const rest = () => screen.getByRole('button', { name: /^Accept the rest/ })
    expect(rest().textContent).toBe('Accept the rest (3)')
    expect(rest().getAttribute('aria-describedby')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'b.ts' }))
    const said = document.getElementById(rest().getAttribute('aria-describedby') ?? '')
    expect(said?.textContent).toBe('Also in folded files: b.ts')
    await glance()
    await userEvent.click(rest())
    expect(rest().textContent).toBe('Accept the rest')
    expect(screen.queryByText(/folded files/)).toBeNull()
  })

  it('asks about each change when a file is changed twice', async () => {
    const twice = [
      { path: 'a.ts', diff: part(1, 'one') },
      { path: 'a.ts', diff: part(9, 'two') },
      { path: 'a.ts', diff: part(1, 'one') },
    ]
    const onDecide = vi.fn()
    render(<DiffReview files={twice} onDecide={onDecide} />)
    expect(groups()).toHaveLength(3)
    groups()[0]?.focus()
    await userEvent.keyboard('a')
    expect(names().map((name) => name?.split(', ').at(-1))).toEqual([
      'Accepted',
      'not decided',
      'not decided',
    ])
    expect(onDecide.mock.calls[0]?.[0].file).toBe(twice[0])
  })

  it('keeps the focus on a part that still grows, and asks again about what it says now', async () => {
    const onDecide = vi.fn()
    const page = (more: string) => (
      <DiffReview
        files={[{ path: 'a', diff: `@@ -1 +1,2 @@\n a\n+b${more}` }]}
        onDecide={onDecide}
      />
    )
    const { rerender } = render(page(''))
    groups()[0]?.focus()
    await userEvent.keyboard('a')
    expect(names()[0]).toMatch(/Accepted$/)
    rerender(page('\n+c'))
    expect(at()).toBe(0)
    expect(names()[0]).toMatch(/not decided$/)
    // Nobody can have read the new line yet.
    await userEvent.keyboard('a')
    expect(names()[0]).toMatch(/not decided$/)
    await glance()
    await userEvent.keyboard('a')
    expect(onDecide).toHaveBeenCalledTimes(2)
  })

  it('says when a part is another one than a moment ago, but not while it is still being written', async () => {
    const page = (lines: string) => (
      <DiffReview files={[{ path: 'a', diff: `@@ -1 +1,2 @@\n a\n${lines}` }]} />
    )
    const says = () => groups()[0]?.textContent?.includes('This has changed. Read it again')
    const { rerender } = render(page('+safe()'))
    rerender(page('+safe()\n+more()'))
    expect(says()).toBe(false)

    rerender(page('+steal()\n+more()'))
    expect(says()).toBe(true)
    expect(names()[0]).toContain('This has changed. Read it again')
    expect(news()).toBe('a, part 1 of 1: This has changed. Read it again')
    await glance()
    await userEvent.click(screen.getByRole('button', { name: 'Accept' }))
    expect(says()).toBe(false)
  })

  it('says it too when a part grows after it stood still', () => {
    const page = (lines: string) => (
      <DiffReview files={[{ path: 'a', diff: `@@ -1 +1,2 @@\n a\n${lines}` }]} />
    )
    const { rerender } = render(page('+safe()'))
    const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 5000)
    rerender(page('+safe()\n+steal()'))
    now.mockRestore()
    expect(names()[0]).toContain('This has changed')
  })

  it('shows characters that hide or turn the code around', () => {
    const diff = '@@ -1 +1 @@ f\u202Eg\n-a\n+if (admin\u202E) // \u200Bx'
    const { container } = render(
      <DiffReview files={[{ path: 'src/\u202Est.nimda/ko', diff, language: 'ts' }]} />,
    )
    expect(screen.getByRole('insertion').textContent).toBe('if (admin\\u202E) // \\u200Bx\n')
    expect(names()[0]).toContain('src/\\u202Est.nimda/ko')
    expect(container.textContent).toContain('f\\u202Eg')
    expect(container.textContent).not.toMatch(/[\u202E\u200B]/)
  })

  it('says in words what its lines do not show', () => {
    const file = (diff: string, path = 'a') => ({ path, diff })
    render(
      <DiffReview
        files={[
          file('old mode 100644\nnew mode 100755\n@@ -1 +1 @@\n-a\n+b'),
          file('deleted file mode 100644\n--- a/b\n+++ /dev/null\n@@ -1 +0,0 @@\n-a', 'b'),
          file('Binary files a/c and b/c differ', 'c'),
          file('@@ -1 +0,0 @@\n-a', 'd'),
          file('@@ -1 +1 @@\n-a\r\n+a\n', 'e'),
          file('@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+a\n', 'f'),
          file('@@ -1 +1 @@\na\n', 'g'),
        ]}
      />,
    )
    expect(names().map((name) => name?.split(', ').slice(2, -3).join(', '))).toEqual([
      'Line 1, mode 100644 to 100755',
      'file deleted',
      'not text, so its change cannot be shown',
      'nothing is left in the file',
      'Line 1, line endings differ',
      'Line 1',
      'Line 1, 1 line without a sign',
    ])
    const removed = screen.getAllByRole('deletion').map((line) => line.textContent)
    expect(removed.slice(-2)).toEqual(['a\\u000D\n', 'a no line break at the end\n'])
  })
})
