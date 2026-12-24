import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wirework } from '../look/provider'
import { WireGraph, type WireGraphHandle, type WireGraphLink, type WireGraphNode } from '.'

const nodes: WireGraphNode[] = [
  { id: 'site', label: 'Site' },
  { id: 'api', label: 'API' },
  { id: 'db', label: 'Database' },
  { id: 'spare', label: 'Spare database' },
  { id: 'mail', label: 'Mail' },
]
const links: WireGraphLink[] = [
  { from: 'api', to: 'site' },
  { from: 'db', to: 'api', needs: 'any' },
  { from: 'spare', to: 'api', needs: 'any' },
  { from: 'mail', to: 'api', needs: 'optional' },
]
const patch = (id: string, change: Partial<WireGraphNode>) =>
  nodes.map((node) => (node.id === id ? { ...node, ...change } : node))

afterEach(() => vi.restoreAllMocks())

describe('WireGraph', () => {
  it('is a named figure with plain names when nothing can be pressed', () => {
    render(<WireGraph label="Shop" nodes={nodes} links={links} />)
    const figure = screen.getByRole('figure', { name: 'Shop' })
    expect(within(figure).getAllByRole('listitem')).toHaveLength(5)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('makes every name a button that reports its id', async () => {
    const press = vi.fn()
    render(
      <WireGraph
        label="Shop"
        nodes={patch('mail', { disabled: true })}
        links={links}
        onNodePress={press}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Database' }))
    screen.getByRole('button', { name: 'API' }).focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Mail' }))
    expect(press.mock.calls).toEqual([['db'], ['api']])
  })

  it('says in text what the wires show', () => {
    const broken = links.map((link): WireGraphLink => {
      return link.from === 'db' ? { ...link, signal: 'failed' } : link
    })
    render(
      <WireGraph
        label="Shop"
        nodes={patch('api', { signal: 'strained', note: 'slow' })}
        links={broken}
        onNodePress={() => {}}
      />,
    )
    expect(
      screen.getByRole('button', {
        name: 'API slow',
        description:
          'Is strained. Needs Database (failed) or Spare database. Can work without Mail.',
      }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Site', description: 'Needs API.' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Mail', description: 'Needs nothing.' })).toBeTruthy()
  })

  it('has the same text without buttons, and lets an app write its own', () => {
    const { rerender } = render(<WireGraph label="Shop" nodes={nodes} links={links} />)
    expect(screen.getByText('Needs API.')).toBeTruthy()
    rerender(
      <WireGraph
        label="Shop"
        nodes={nodes}
        links={links}
        describe={({ label }, needs) => `${label} braucht ${needs.length}`}
      />,
    )
    expect(screen.getByText('API braucht 3')).toBeTruthy()
  })

  it('puts damage in words even when the app gives none', () => {
    render(<WireGraph label="Shop" nodes={patch('db', { signal: 'down' })} links={links} />)
    expect(screen.getByText('down')).toBeTruthy()
  })

  it('reads from left to right, whatever the order of the props', () => {
    render(<WireGraph label="Shop" nodes={nodes} links={links} onNodePress={() => {}} />)
    const names = screen.getAllByRole('button').map((button) => button.textContent)
    expect(names.slice(0, 3).toSorted()).toEqual(['Database', 'Mail', 'Spare database'])
    expect(names.slice(3)).toEqual(['API', 'Site'])
  })

  it('marks the selected node', () => {
    render(
      <WireGraph label="Shop" nodes={nodes} links={links} selected="db" onNodePress={() => {}} />,
    )
    const current = screen.getAllByRole('button', { current: true })
    expect(current.map((button) => button.textContent)).toEqual(['Database'])
  })

  it('warns about links it cannot draw, and draws the rest', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const ghost = [...links, { from: 'ghost', to: 'api' }]
    const { rerender } = render(<WireGraph label="Shop" nodes={nodes} links={ghost} />)
    rerender(<WireGraph label="Shop" nodes={[...nodes]} links={[...ghost]} />)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain('there is no node "ghost"')
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
  })

  it('scrolls itself to a node on request', () => {
    const scroll = vi.spyOn(Element.prototype, 'scrollTo').mockImplementation(() => {})
    const graph = createRef<WireGraphHandle>()
    render(<WireGraph ref={graph} label="Shop" nodes={nodes} links={links} />)
    graph.current?.scrollToNode('nobody')
    expect(scroll).not.toHaveBeenCalled()
    graph.current?.scrollToNode('site')
    expect(scroll.mock.instances[0]).toBe(screen.getByRole('figure'))
  })

  it('jumps to the new places when motion is off, and glides otherwise', () => {
    const place = () => screen.getByText('Database').closest('li')?.style.transform
    const more = [...nodes, { id: 'disk', label: 'Disk' }]
    const deeper = [...links, { from: 'disk', to: 'db' }]
    const graph = (motion: 'off' | 'calm', all: boolean) => (
      <Wirework motion={motion}>
        <WireGraph label="Shop" nodes={all ? more : nodes} links={all ? deeper : links} />
      </Wirework>
    )
    const { rerender } = render(graph('off', false))
    const start = place()
    rerender(graph('off', true))
    const end = place()
    expect(end).not.toBe(start)
    rerender(graph('calm', false))
    expect(place()).toBe(end)
  })
})
