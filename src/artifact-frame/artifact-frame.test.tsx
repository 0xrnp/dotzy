import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ArtifactFrame, type ArtifactVersion } from '.'

const versions: ArtifactVersion[] = [
  { id: 'a', note: 'First', code: 'one()' },
  { id: 'b', code: 'two()' },
]
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const show = (version: ArtifactVersion | undefined) => <p>made: {version?.id}</p>

function Counter() {
  const [count, setCount] = useState(0)
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      count {count}
    </button>
  )
}
function Broken({ id }: { id: string | undefined }) {
  if (id === 'b') throw new Error('no')
  return <p>made: {id}</p>
}
/** Draws itself again when it hears of an error, with another element. */
function Chat({ id, told }: { id: string; told: (error: unknown) => void }) {
  const [errors, setErrors] = useState(0)
  return (
    <ArtifactFrame
      title={`${errors} told`}
      onPreviewError={(error) => {
        told(error)
        setErrors((count) => count + 1)
      }}
    >
      <Broken id={id} />
    </ArtifactFrame>
  )
}

describe('ArtifactFrame', () => {
  it('shows the newest version, and goes through the others', async () => {
    const onVersionChange = vi.fn()
    render(
      <ArtifactFrame title="Card" versions={versions} onVersionChange={onVersionChange}>
        {show}
      </ArtifactFrame>,
    )
    expect(screen.getByRole('region', { name: 'Card' })).toBeTruthy()
    expect(screen.getByText('made: b')).toBeTruthy()
    await userEvent.click(button('Newer version'))
    expect(onVersionChange).not.toHaveBeenCalled()
    await userEvent.click(button('Older version'))
    expect(screen.getByText('made: a')).toBeTruthy()
    expect(onVersionChange).toHaveBeenCalledWith('a')
    expect(document.activeElement).toBe(button('Older version'))
    expect(screen.getAllByRole('status').some((one) => one.textContent === 'Version 1 of 2')).toBe(
      true,
    )
    await userEvent.click(button('Version 1 of 2'))
    const items = await screen.findAllByRole('menuitem')
    expect(items.map((item) => item.textContent)).toEqual(['Version 2', '1. First'])
  })

  it('goes on to a new version, but not under someone who looks at an old one', async () => {
    const { rerender } = render(
      <ArtifactFrame title="Card" versions={versions.slice(0, 1)}>
        {show}
      </ArtifactFrame>,
    )
    rerender(
      <ArtifactFrame title="Card" versions={versions}>
        {show}
      </ArtifactFrame>,
    )
    expect(screen.getByText('made: b')).toBeTruthy()
    await userEvent.click(button('Older version'))
    rerender(
      <ArtifactFrame title="Card" versions={[...versions, { id: 'c' }]}>
        {show}
      </ArtifactFrame>,
    )
    expect(screen.getByText('made: a')).toBeTruthy()
    await userEvent.click(button('See version 3'))
    expect(screen.getByText('made: c')).toBeTruthy()
    expect(document.activeElement).toBe(button('Version 3 of 3'))
  })

  it('shows the code of the version, and copies it', async () => {
    const user = userEvent.setup()
    render(
      <ArtifactFrame title="Card" versions={versions} language="ts">
        {show}
      </ArtifactFrame>,
    )
    expect(screen.queryByText('two')).toBeNull()
    await user.click(screen.getByRole('tab', { name: 'Code' }))
    expect(screen.getByRole('tabpanel').textContent).toContain('two()')
    await user.click(button('Older version'))
    expect(screen.getByRole('tabpanel').textContent).toContain('one()')
    await user.click(screen.getAllByRole('button', { name: 'Copy' })[0] ?? document.body)
    expect(await navigator.clipboard.readText()).toBe('one()')
  })

  it('keeps what someone did in the preview while they look at the code', async () => {
    render(
      <ArtifactFrame title="Card" code="x">
        <Counter />
      </ArtifactFrame>,
    )
    await userEvent.click(button('count 0'))
    await userEvent.click(screen.getByRole('tab', { name: 'Code' }))
    await userEvent.click(screen.getByRole('tab', { name: 'Preview' }))
    expect(button('count 1')).toBeTruthy()
  })

  it('stays when the preview breaks, and tries the next version again', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onPreviewError = vi.fn()
    render(
      <ArtifactFrame title="Card" versions={versions} onPreviewError={onPreviewError}>
        {(version) => <Broken id={version?.id} />}
      </ArtifactFrame>,
    )
    expect(screen.getByText(/does not run/)).toBeTruthy()
    expect(onPreviewError).toHaveBeenCalledTimes(1)
    await userEvent.click(button('Older version'))
    expect(screen.getByText('made: a')).toBeTruthy()
    log.mockRestore()
  })

  it('says how the writing ended, but not what was ready before', () => {
    const frame = (state: 'streaming' | 'done' | 'failed') => (
      <ArtifactFrame title="Card" state={state} error="Lost" onRetry={() => {}}>
        text
      </ArtifactFrame>
    )
    const { rerender } = render(frame('streaming'))
    const news = () => screen.getAllByRole('status').map((one) => one.textContent)
    expect(news()).toEqual(['', ''])
    act(() => rerender(frame('failed')))
    expect(news()).toEqual(['Not finished', ''])
    expect(screen.getByText('Lost')).toBeTruthy()
    expect(button('Try again')).toBeTruthy()
  })

  it('has no views and no copy button for something without code, and opens only what is safe', () => {
    const { rerender } = render(
      <ArtifactFrame title="Letter" href="data:text/html,made">
        Dear all
      </ArtifactFrame>,
    )
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    rerender(
      <ArtifactFrame title="Letter" href="/letter" versions={[]}>
        Dear all
      </ArtifactFrame>,
    )
    expect(screen.getByRole('link', { name: 'Open' }).getAttribute('href')).toBe('/letter')
  })

  it('shows characters that hide in the code, and copies it as it is', async () => {
    const user = userEvent.setup()
    const code = 'if (admin\u202E) go()'
    render(
      <ArtifactFrame title={'Ca\u200Brd'} code={code} language="ts" defaultView="code">
        text
      </ArtifactFrame>,
    )
    expect(screen.getByRole('heading').textContent).toBe('Ca\\u200Brd')
    expect(screen.getByRole('tabpanel').textContent).toContain('if (admin\\u202E) go()')
    for (const copy of screen.getAllByRole('button', { name: 'Copy' })) {
      await user.click(copy)
      expect(await navigator.clipboard.readText()).toBe(code)
    }
  })

  it('tries a preview again when the page gives another one', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const page = (id: string) => (
      <ArtifactFrame title="Card">
        <Broken id={id} />
      </ArtifactFrame>
    )
    const { rerender } = render(page('b'))
    expect(screen.getByText(/does not run/)).toBeTruthy()
    rerender(page('a'))
    expect(screen.getByText('made: a')).toBeTruthy()
    log.mockRestore()
  })

  it('tells the page once of a preview that stays broken, though that draws it again', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const told = vi.fn()
    const { rerender } = render(<Chat id="b" told={told} />)
    expect(told).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading').textContent).toBe('1 told')
    rerender(<Chat id="a" told={told} />)
    expect(screen.getByText('made: a')).toBeTruthy()
    rerender(<Chat id="b" told={told} />)
    expect(told).toHaveBeenCalledTimes(2)
    log.mockRestore()
  })

  it('follows the code while it is written, and is not busy around the words about it', () => {
    const grown: (() => void)[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(told: () => void) {
          grown.push(told)
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    const frame = (state: 'streaming' | 'done') => (
      <ArtifactFrame title="Card" code="one" state={state} defaultView="code">
        text
      </ArtifactFrame>
    )
    const { rerender, unmount } = render(frame('streaming'))
    const view = screen.getByRole('region', { name: 'Code' })
    Object.defineProperties(view, { scrollHeight: { value: 900 }, clientHeight: { value: 200 } })
    act(() => {
      for (const told of grown) told()
    })
    expect(view.scrollTop).toBe(700)
    const news = [...document.querySelectorAll('.dz-artifact > [role=status]')]
    expect(news).toHaveLength(2)
    expect(news.every((status) => status.closest('[aria-busy]') === null)).toBe(true)
    expect(document.querySelector('[aria-busy]')?.textContent).toContain('one')
    rerender(frame('done'))
    expect(document.querySelector('[aria-busy]')).toBeNull()
    unmount()
    vi.unstubAllGlobals()
  })
})
