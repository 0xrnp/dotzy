import { readFileSync } from 'node:fs'
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import { descriptionOf } from '../test/description'
import { Canvas, CanvasControls, type CanvasHandle, CanvasMinimap } from '.'
import { Router } from './route'

const nodes = [
  { id: 'a', label: 'inbox', x: 0, y: 0 },
  { id: 'b', label: 'read', x: 300, y: 0, group: 'g' },
  { id: 'c', label: 'send', x: 0, y: 200, group: 'g' },
]
const links = [{ from: 'a', to: 'b', ends: { from: 'any', to: 'one' } }] as const
const groups = [{ id: 'g', label: 'Agent' }]
const button = (name: string) => screen.getByRole('button', { name })
const press = (pointerId: number, pointerType = 'mouse', clientX = 10) =>
  fireEvent.pointerDown(button('inbox'), {
    button: 0,
    clientX,
    clientY: 10,
    pointerId,
    pointerType,
  })
const held = () => button('inbox').closest('li')?.hasAttribute('data-held')
const root = () => screen.getByRole('region', { name: 'Letters' })

/** The test browser has no layout, and a canvas without a size has no view to move. */
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40)
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('Canvas', () => {
  it('says every link of a node in words', () => {
    render(<Canvas label="Letters" nodes={nodes} links={links} />)
    expect(descriptionOf(button('inbox'))).toBe('1 link: to read, any number to one.')
    expect(descriptionOf(button('read'))).toBe('1 link: from inbox, one to any number.')
    expect(descriptionOf(button('send'))).toBe('No links.')
  })

  it('has one Tab stop for its nodes, and arrows go to the next one in that direction', async () => {
    render(<Canvas label="Letters" nodes={nodes} links={links} />)
    await userEvent.tab()
    expect(document.activeElement).toBe(button('inbox'))
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(button('read'))
    await userEvent.keyboard('{ArrowLeft}{ArrowDown}')
    expect(document.activeElement).toBe(button('send'))
    await userEvent.tab()
    expect(root().contains(document.activeElement)).toBe(false)
  })

  it('chooses one, several with Shift, and none with Escape', async () => {
    const onSelect = vi.fn()
    render(<Canvas label="Letters" nodes={nodes} onSelect={onSelect} />)
    fireEvent.click(button('inbox'))
    expect(button('inbox').getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(button('read'), { shiftKey: true })
    expect(onSelect).toHaveBeenLastCalledWith(['a', 'b'])
    button('read').focus()
    await userEvent.keyboard('{Escape}')
    expect(onSelect).toHaveBeenLastCalledWith([])
  })

  it('moves a node with Shift and an arrow, and says where it is', async () => {
    const onNodeMove = vi.fn()
    render(<Canvas label="Letters" nodes={nodes} onNodeMove={onNodeMove} snap={10} />)
    button('inbox').focus()
    await userEvent.keyboard('{Shift>}{ArrowRight}{/Shift}')
    expect(onNodeMove).toHaveBeenCalledWith([{ id: 'a', x: 10, y: 0 }])
    expect(screen.getByRole('status').textContent).toBe('inbox is at 10, 0')
  })

  it('reports a drag once, when the node is let go, and does not take it for a press', () => {
    const [onNodeMove, onSelect] = [vi.fn(), vi.fn()]
    const view = { x: 0, y: 0, zoom: 0.5 }
    render(
      <Canvas
        label="Letters"
        nodes={nodes}
        view={view}
        onNodeMove={onNodeMove}
        onSelect={onSelect}
      />,
    )
    const grip = button('inbox')
    fireEvent.pointerDown(grip, { button: 0, clientX: 10, clientY: 10, pointerId: 1 })
    fireEvent.pointerMove(window, { clientX: 30, clientY: 20, pointerId: 1 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 35, pointerId: 1 })
    expect(onNodeMove).not.toHaveBeenCalled()
    fireEvent.pointerUp(window, { clientX: 60, clientY: 35, pointerId: 1 })
    fireEvent.click(grip, { detail: 1 })
    // At half the size a pixel of the window is two of the canvas.
    expect(onNodeMove).toHaveBeenCalledExactlyOnceWith([{ id: 'a', x: 100, y: 50 }])
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('leaves the wheel to the page until it is entered, and always zooms with Ctrl', () => {
    render(<Canvas label="Letters" nodes={nodes} />)
    const wheel = (ctrlKey = false) => {
      const event = createEvent.wheel(button('inbox'), { deltaY: 40 })
      // The wheel of the test browser knows no keys and no place.
      Object.assign(event, { ctrlKey, clientX: 0, clientY: 0 })
      // `false` means that the canvas has taken it.
      return fireEvent(button('inbox'), event)
    }
    expect(wheel()).toBe(true)
    expect(wheel(true)).toBe(false)
    act(() => button('inbox').focus())
    expect(wheel()).toBe(false)
  })

  it('zooms with two fingers on a trackpad in Safari, and leaves fingers on glass to the pointers', async () => {
    const onViewChange = vi.fn()
    render(
      <Canvas
        label="Letters"
        nodes={nodes}
        defaultView={{ x: 0, y: 0, zoom: 1 }}
        onViewChange={onViewChange}
      />,
    )
    const pinch = (type: string, scale: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      return fireEvent(button('inbox'), Object.assign(event, { scale, clientX: 0, clientY: 0 }))
    }
    fireEvent.pointerDown(button('inbox'), { pointerType: 'touch', pointerId: 1 })
    expect(pinch('gesturestart', 1)).toBe(false)
    expect(pinch('gesturechange', 0.5)).toBe(false)
    fireEvent.pointerUp(window, { pointerType: 'touch', pointerId: 1 })
    expect(pinch('gesturestart', 1)).toBe(false)
    expect(pinch('gesturechange', 1.5)).toBe(false)
    await waitFor(() => expect(onViewChange).toHaveBeenCalled(), { timeout: 3000 })
    expect(onViewChange.mock.lastCall?.[0].zoom).toBeCloseTo(1.5)
  })

  it('folds a group, which takes its nodes out of reach', async () => {
    const onFoldedChange = vi.fn()
    render(<Canvas label="Letters" nodes={nodes} groups={groups} onFoldedChange={onFoldedChange} />)
    const head = button('Agent')
    expect(head.getAttribute('aria-expanded')).toBe('true')
    await userEvent.click(head)
    expect(onFoldedChange).toHaveBeenCalledWith(['g'])
    expect(button('Agent 2 inside').getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('read').closest('li')?.hasAttribute('inert')).toBe(true)
  })

  it('gives places to nodes that have none, and reveals one', async () => {
    const canvas = { current: null as CanvasHandle | null }
    const onViewChange = vi.fn()
    render(
      <Canvas
        ref={canvas}
        label="Letters"
        nodes={nodes.map(({ id, label }) => ({ id, label }))}
        links={links}
        onViewChange={onViewChange}
      />,
    )
    const places = canvas.current?.nodes() ?? []
    expect(new Set(places.map(({ x, y }) => `${x} ${y}`)).size).toBe(3)
    act(() => canvas.current?.reveal('b'))
    await waitFor(() => expect(onViewChange).toHaveBeenCalled(), { timeout: 3000 })
    const target = places.find(({ id }) => id === 'b')
    expect(onViewChange.mock.lastCall?.[0].x).toBeCloseTo((target?.x ?? 0) + 50, 0)
  })

  it('gives the view back to an app that keeps it', async () => {
    const onViewChange = vi.fn()
    const view = { x: 0, y: 0, zoom: 1 }
    const canvas = (
      <Canvas label="Letters" nodes={nodes} view={view} onViewChange={onViewChange}>
        <CanvasControls />
      </Canvas>
    )
    render(canvas)
    await userEvent.click(button('Zoom in'))
    await waitFor(() => expect(onViewChange).toHaveBeenCalled(), { timeout: 3000 })
    expect(onViewChange.mock.calls[0]?.[0].zoom).toBeCloseTo(1.4)
    await waitFor(() => expect(button('Show everything. Now at 100%')).toBeDefined(), {
      timeout: 3000,
    })
  })

  it('follows the hand, and goes back when the app does not take the new place', async () => {
    render(<Canvas label="Letters" nodes={nodes} />)
    const item = button('inbox').closest('li')
    press(1)
    fireEvent.pointerMove(window, { clientX: 60, clientY: 35, pointerId: 1 })
    await waitFor(() => expect(item?.style.transform).toBe('translate(50px, 25px)'))
    fireEvent.pointerUp(window, { clientX: 60, clientY: 35, pointerId: 1 })
    await waitFor(() => expect(item?.style.transform).toBe('translate(0px, 0px)'))
  })

  it('puts a node back when the browser takes the pointer away', async () => {
    const onNodeMove = vi.fn()
    render(<Canvas label="Letters" nodes={nodes} onNodeMove={onNodeMove} />)
    press(1)
    fireEvent.pointerMove(window, { clientX: 60, clientY: 35, pointerId: 1 })
    fireEvent.pointerCancel(window, { pointerId: 1 })
    expect(held()).toBe(false)
    expect(onNodeMove).not.toHaveBeenCalled()
  })

  it('lets go of a node when a second finger comes, or Escape', async () => {
    render(<Canvas label="Letters" nodes={nodes} />)
    act(() => button('inbox').focus())
    press(1, 'touch')
    expect(held()).toBe(true)
    press(2, 'touch')
    expect(held()).toBe(false)
    fireEvent.pointerUp(window, { pointerId: 1 })
    fireEvent.pointerUp(window, { pointerId: 2 })
    press(3)
    expect(held()).toBe(true)
    await userEvent.keyboard('{Escape}')
    expect(held()).toBe(false)
  })

  it('zooms with two fingers', async () => {
    const onViewChange = vi.fn()
    const start = { x: 0, y: 0, zoom: 0.5 }
    render(<Canvas label="Letters" nodes={nodes} defaultView={start} onViewChange={onViewChange} />)
    press(1, 'touch', 100)
    press(2, 'touch', 200)
    fireEvent.pointerMove(window, { clientX: 300, clientY: 10, pointerId: 2 })
    await waitFor(() => expect(onViewChange).toHaveBeenCalled())
    expect(onViewChange.mock.lastCall?.[0].zoom).toBeCloseTo(1)
  })

  it('is moved only by the pointer that took the node', () => {
    const onNodeMove = vi.fn()
    render(<Canvas label="Letters" nodes={nodes} onNodeMove={onNodeMove} />)
    press(1)
    fireEvent.pointerMove(window, { clientX: 400, clientY: 400, pointerId: 7 })
    fireEvent.pointerUp(window, { clientX: 10, clientY: 10, pointerId: 1 })
    expect(onNodeMove).not.toHaveBeenCalled()
    press(1)
    fireEvent.pointerUp(window, { clientX: 400, clientY: 400, pointerId: 7 })
    expect(held()).toBe(true)
    fireEvent.pointerMove(window, { clientX: 30, clientY: 10, pointerId: 1 })
    fireEvent.pointerUp(window, { clientX: 30, clientY: 10, pointerId: 1 })
    expect(onNodeMove).toHaveBeenCalledExactlyOnceWith([{ id: 'a', x: 20, y: 0 }])
  })

  it('takes the first press of a key after a drag that ended outside', async () => {
    const onSelect = vi.fn()
    render(<Canvas label="Letters" nodes={nodes} onSelect={onSelect} />)
    act(() => button('inbox').focus())
    press(1)
    fireEvent.pointerMove(window, { clientX: 60, clientY: 35, pointerId: 1 })
    fireEvent.pointerUp(document.body, { clientX: 900, clientY: 35, pointerId: 1 })
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(['a'])
  })

  it('takes the first press on a control after a drag that ended outside', async () => {
    const onViewChange = vi.fn()
    render(
      <Canvas label="Letters" nodes={nodes} onViewChange={onViewChange}>
        <CanvasControls />
      </Canvas>,
    )
    press(1)
    fireEvent.pointerMove(window, { clientX: 60, clientY: 35, pointerId: 1 })
    fireEvent.pointerUp(document.body, { clientX: 900, clientY: 35, pointerId: 1 })
    fireEvent.pointerDown(button('Zoom in'), { pointerId: 1 })
    fireEvent.click(button('Zoom in'), { detail: 1 })
    await waitFor(() => expect(onViewChange).toHaveBeenCalled(), { timeout: 3000 })
  })

  it('looks for exact ways of very many links only when the hand lets go', async () => {
    const route = vi.spyOn(Router.prototype, 'route')
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `n${i}`,
      label: `n${i}`,
      x: 300,
      y: i * 60,
    }))
    render(
      <Canvas
        label="Letters"
        nodes={[{ id: 'a', label: 'inbox', x: 0, y: 0 }, ...many]}
        links={many.map(({ id }) => ({ from: 'a', to: id }))}
      />,
    )
    const isRough = () => route.mock.lastCall?.[2].rough
    expect(isRough()).toBe(false)
    press(1)
    fireEvent.pointerMove(window, { clientX: 60, clientY: 35, pointerId: 1 })
    await waitFor(() => expect(isRough()).toBe(true))
    fireEvent.pointerUp(window, { clientX: 60, clientY: 35, pointerId: 1 })
    await waitFor(() => expect(isRough()).toBe(false))
    expect(route.mock.lastCall?.[0].length).toBe(30)
  })

  it('marks what a pointed node is linked to, and all that is in a group', () => {
    render(<Canvas label="Letters" nodes={nodes} links={links} groups={groups} />)
    const near = () =>
      nodes.filter(({ label }) => button(label).closest('li')?.hasAttribute('data-near'))
    fireEvent.pointerOver(button('inbox'))
    expect(near().map(({ id }) => id)).toEqual(['a', 'b'])
    fireEvent.pointerOver(button('Agent'))
    expect(near().map(({ id }) => id)).toEqual(['a', 'b', 'c'])
    fireEvent.pointerLeave(root())
    expect(near()).toEqual([])
  })

  it('gives a place to nodes whose own is not a number, or is taken away', () => {
    const canvas = { current: null as CanvasHandle | null }
    const broken = nodes.map((node) => ({ ...node, x: Number.NaN }))
    const { rerender } = render(
      <Canvas ref={canvas} label="Letters" nodes={broken} links={links} />,
    )
    const different = () =>
      new Set(
        canvas.current?.nodes().map(({ x, y }) => (Number.isFinite(x + y) ? `${x} ${y}` : '')),
      )
    expect(different().size).toBe(3)
    expect(different().has('')).toBe(false)
    rerender(<Canvas ref={canvas} label="Letters" nodes={nodes} links={links} />)
    expect(canvas.current?.nodes()[1]).toMatchObject({ x: 300, y: 0 })
    const bare = nodes.map(({ id, label }) => ({ id, label }))
    rerender(<Canvas ref={canvas} label="Letters" nodes={bare} links={links} />)
    expect(different().size).toBe(3)
  })

  it('spreads nodes out when the app takes their places away', () => {
    const canvas = { current: null as CanvasHandle | null }
    const { rerender } = render(<Canvas ref={canvas} label="Letters" nodes={nodes} />)
    const bare = nodes.map((node) => ({ ...node, x: undefined, y: undefined }))
    rerender(<Canvas ref={canvas} label="Letters" nodes={bare} />)
    expect(new Set(canvas.current?.nodes().map(({ x, y }) => `${x} ${y}`)).size).toBe(3)
  })

  it('forgets nodes that are gone, also when they are chosen', () => {
    const canvas = { current: null as CanvasHandle | null }
    const all = <Canvas ref={canvas} label="Letters" nodes={nodes} links={links} selected={['b']} />
    const { rerender } = render(all)
    expect(root().hasAttribute('data-active')).toBe(true)
    const left = nodes.filter(({ id }) => id !== 'b')
    rerender(<Canvas ref={canvas} label="Letters" nodes={left} selected={['b']} />)
    expect(canvas.current?.nodes().map(({ id }) => id)).toEqual(['a', 'c'])
    expect(root().hasAttribute('data-active')).toBe(false)
  })

  it('reports a view that someone asked for, and not the one it chose itself', async () => {
    const onViewChange = vi.fn()
    const far = [...nodes, { id: 'far', label: 'far', x: 4000, y: 0 }]
    render(
      <Canvas label="Letters" nodes={far} onViewChange={onViewChange}>
        <CanvasControls />
        <CanvasMinimap />
      </Canvas>,
    )
    await new Promise((done) => setTimeout(done, 300))
    expect(onViewChange).not.toHaveBeenCalled()
    const wide = expect.objectContaining({ x: 2050 })
    await userEvent.click(button('Zoom in'))
    await waitFor(() => expect(onViewChange).toHaveBeenCalledTimes(1), { timeout: 3000 })
    await userEvent.click(screen.getByRole('button', { name: /^Show everything/ }))
    await waitFor(() => expect(onViewChange).toHaveBeenCalledTimes(2), { timeout: 3000 })
    expect(onViewChange).toHaveBeenLastCalledWith(wide)
    // A screen reader presses without a pointer and without a key.
    await userEvent.click(button('Zoom in'))
    await waitFor(() => expect(onViewChange).toHaveBeenCalledTimes(3), { timeout: 3000 })
    fireEvent.click(button('Overview'))
    await waitFor(() => expect(onViewChange).toHaveBeenCalledTimes(4), { timeout: 3000 })
    expect(onViewChange).toHaveBeenLastCalledWith(wide)
  })

  it('gives an app that keeps its view that view back, also after showing everything', async () => {
    const onViewChange = vi.fn()
    const far = [...nodes, { id: 'far', label: 'far', x: 4000, y: 0 }]
    const view = { x: 0, y: 0, zoom: 1 }
    render(
      <Canvas label="Letters" nodes={far} view={view} onViewChange={onViewChange}>
        <CanvasControls />
      </Canvas>,
    )
    await userEvent.click(button('Show everything. Now at 100%'))
    await waitFor(() => expect(onViewChange).toHaveBeenCalledOnce(), { timeout: 3000 })
    expect(onViewChange.mock.lastCall?.[0].zoom).toBeLessThan(0.5)
    await waitFor(() => expect(button('Show everything. Now at 100%')).toBeDefined(), {
      timeout: 3000,
    })
  })

  it('leaves the direction of text to the page', () => {
    const css = readFileSync('src/canvas/canvas.css', 'utf8')
    expect(css).toContain('.dw-canvas-node')
    expect(css).not.toMatch(/[^-]direction:/)
  })

  it('keeps what a page listens for on the small map', () => {
    const [down, move] = [vi.fn(), vi.fn()]
    render(
      <Canvas label="Letters" nodes={nodes}>
        <CanvasMinimap onPointerDown={down} onPointerMove={move} />
      </Canvas>,
    )
    fireEvent.pointerDown(button('Overview'), { pointerId: 1 })
    fireEvent.pointerMove(button('Overview'), { pointerId: 1 })
    expect(down).toHaveBeenCalledOnce()
    expect(move).toHaveBeenCalledOnce()
  })

  it('describes a node whose id has a space', () => {
    const spaced = [{ id: 'order items', label: 'items' }]
    render(<Canvas label="Letters" nodes={spaced} />)
    expect(descriptionOf(button('items'))).toBe('No links.')
  })

  it('leaves out a group with nothing in it', async () => {
    const far = [{ id: 'a', label: 'inbox', x: 5000, y: 5000 }]
    render(
      <Canvas label="Letters" nodes={far} groups={groups}>
        <CanvasControls />
      </Canvas>,
    )
    expect(screen.queryByRole('button', { name: 'Agent' })).toBeNull()
    await waitFor(() => expect(button('Show everything. Now at 100%')).toBeDefined())
  })

  it('puts a label on its link, also one that comes later', () => {
    const { rerender } = render(<Canvas label="Letters" nodes={nodes} links={links} />)
    const named = links.map((link) => ({ ...link, label: 'at once' }))
    rerender(<Canvas label="Letters" nodes={nodes} links={named} />)
    expect(screen.getByText('at once').style.transform).toMatch(/^translate\(200px, /)
  })

  it('moves a link with its row, when only the order of rows changes', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const isRow = this.hasAttribute('data-dw-port')
      const turn = isRow ? [...(this.parentElement?.children ?? [])].indexOf(this) - 1 : 0
      return new DOMRect(0, turn * 20, 100, isRow ? 20 : 40)
    })
    const canvas = (ports: readonly string[]) => (
      <Canvas
        label="Letters"
        nodes={nodes}
        links={[{ from: 'a', fromPort: 'x', to: 'b', toPort: 'x', label: 'at x' }]}
        renderNode={() => ports.map((port) => <p key={port} data-dw-port={port} />)}
      />
    )
    const { rerender } = render(canvas(['x', 'y']))
    expect(screen.getByText('at x').style.transform).toContain(' 10px)')
    rerender(canvas(['y', 'x']))
    await waitFor(() => expect(screen.getByText('at x').style.transform).toContain(' 30px)'))
  })

  it('shows a link break, and does not jump to the end', async () => {
    const step = vi.spyOn(Wire.prototype, 'step')
    const { rerender } = render(<Canvas label="Letters" nodes={nodes} links={links} />)
    await new Promise((done) => setTimeout(done, 100))
    step.mockClear()
    const failed = links.map((link) => ({ ...link, signal: 'failed' as const }))
    rerender(<Canvas label="Letters" nodes={nodes} links={failed} />)
    await new Promise((done) => setTimeout(done, 100))
    const motions = step.mock.calls.flatMap(([, motion], i) => {
      const wire = step.mock.contexts[i]
      return wire instanceof Wire && wire.target.snap === 1 ? [motion] : []
    })
    expect(motions.length).toBeGreaterThan(0)
    expect(motions).not.toContain('off')
  })

  it('waits with the light until the view has come to rest', async () => {
    render(<Canvas label="Letters" nodes={nodes} links={links} />)
    act(() => root().focus())
    fireEvent.wheel(root(), { deltaY: 40 })
    fireEvent.pointerOver(button('inbox'), { pointerType: 'mouse' })
    expect(root().hasAttribute('data-active')).toBe(false)
    await waitFor(() => expect(root().hasAttribute('data-active')).toBe(true))
    fireEvent.wheel(root(), { deltaY: 40 })
    fireEvent.pointerOver(root(), { pointerType: 'mouse' })
    expect(root().hasAttribute('data-active')).toBe(true)
    await waitFor(() => expect(root().hasAttribute('data-active')).toBe(false))
  })

  it('leaves out a link to nowhere, and says so to the developer', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<Canvas label="Letters" nodes={nodes} links={[{ from: 'a', to: 'x' }]} />)
    expect(warn.mock.calls[0]?.[0]).toContain('there is no node "x"')
  })

  it('has controls and a small map that work with the keyboard', async () => {
    render(
      <Canvas label="Letters" nodes={nodes} defaultView={{ x: 0, y: 0, zoom: 1 }}>
        <CanvasControls />
        <CanvasMinimap />
      </Canvas>,
    )
    await userEvent.click(button('Zoom in'))
    await waitFor(() => expect(button('Show everything. Now at 140%')).toBeDefined())
    act(() => button('Overview').focus())
    expect(fireEvent.keyDown(button('Overview'), { key: 'ArrowRight' })).toBe(false)
    expect(descriptionOf(button('Overview'))).toContain('Arrow keys')
  })

  it('is a plain list on a server, and says when there is nothing', () => {
    const html = renderToString(<Canvas label="Letters" nodes={nodes} links={links} />)
    expect(html).toContain('inbox')
    render(<Canvas label="Letters" nodes={[]} />)
    expect(screen.getByText('Nothing here yet')).toBeDefined()
  })
})
