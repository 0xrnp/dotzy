import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import { Player } from '../player'
import { type BalancedServer, balancerFrames, type LoadBalancerFrame, LoadBalancerView } from '.'
import { arrangeBalancer, BALANCER, clientKey, serverKey, wireIn, wireOut } from './layout'
import { leastOpen, roundRobin, slowServer } from './load-balancer-view.demo'

const lines = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const servers: BalancedServer[] = [
  { id: 'a', label: 'App' },
  { id: 'b', signal: 'strained' },
  { id: 'c', weight: 0 },
]

afterEach(() => vi.restoreAllMocks())

describe('LoadBalancerView', () => {
  it('says who gets the request and what each server has to do', () => {
    render(
      <LoadBalancerView
        label="Balancer"
        servers={servers}
        frames={[
          {
            caption: 'One more for `App`.',
            loads: { a: { open: 14, done: 1200 }, b: { open: 1, lost: 2 } },
            signals: { a: 'live' },
            request: { from: 'web', server: 'a' },
            refused: 3,
          },
        ]}
      />,
    )
    expect(lines()).toEqual([
      'A request from web goes to App',
      'App: 14 open, 1,200 done',
      'b: 1 open, 0 done, 2 lost, slow',
      'c: 0 open, 0 done, weight 0',
      '3 refused',
    ])
    expect(document.querySelectorAll('.dz-balancer-dots > span')).toHaveLength(9)
    expect(document.querySelector('figcaption')?.textContent).toBe('One more for App.')
  })

  it('breaks the wire of a dead server, and says that it is down', () => {
    const show = vi.spyOn(Wire.prototype, 'show')
    const frames: LoadBalancerFrame[] = [
      { caption: '', loads: {}, signals: { a: 'down' }, request: {} },
    ]
    render(<LoadBalancerView label="Balancer" servers={servers.slice(0, 1)} frames={frames} />)
    expect(show.mock.calls.map(([signal]) => signal)).toContain('failed')
    expect(lines()).toEqual([
      'No server can take the request from clients',
      'App: 0 open, 0 done, down',
    ])
  })

  it('shows what a slow server does to two rules', () => {
    const view = (frames: LoadBalancerFrame[]) => (
      <LoadBalancerView label="Balancer" servers={slowServer.servers} frames={frames} step={12} />
    )
    expect(leastOpen).toHaveLength(roundRobin.length)
    const { rerender } = render(view(roundRobin))
    expect(lines()).toContain('app 2: 4 open, 0 done, slow')
    rerender(view(leastOpen))
    expect(lines()).toContain('app 2: 2 open, 0 done, slow')
  })

  it('follows a player, and takes words and a description', () => {
    const frames = balancerFrames({ ...slowServer, rule: 'random' })
    render(
      <Player frames={frames}>
        <LoadBalancerView
          label="Balancer"
          servers={slowServer.servers}
          rule="random"
          frames={frames}
          labels={{ balancer: 'Verteiler' }}
          describe={({ loads }) => `${Object.keys(loads).length} servers`}
        />
      </Player>,
    )
    expect(lines()).toEqual(['3 servers'])
    expect(screen.getByText('Verteiler')).toBeTruthy()
    expect(document.querySelector('figcaption')).toBeNull()
  })

  it('draws a few of very many clients', () => {
    const frames = Array.from({ length: 500 }, (_, i) => ({
      caption: '',
      loads: {},
      request: { from: `client ${i}`, server: 'a' },
    }))
    render(<LoadBalancerView label="Balancer" servers={servers} frames={frames} step={400} />)
    expect(screen.getByText('493 more')).toBeTruthy()
    expect(document.querySelectorAll('.dz-balancer-client')).toHaveLength(8)
    expect(lines()[0]).toBe('A request from client 400 goes to App')
  })

  it('warns about names that do not exist, and shows nothing without frames', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { container, rerender } = render(
      <LoadBalancerView
        label="Balancer"
        servers={[{ id: 'a', weight: -1 }, { id: 'a' }]}
        clients={['web']}
        frames={[
          {
            caption: '',
            loads: { x: { open: Number.NaN } },
            signals: { y: 'down' },
            request: { from: 'v', server: 'z' },
          },
        ]}
      />,
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'LoadBalancerView: there is more than one "a", so give each an id of its own.',
      'LoadBalancerView: the weight of "a" is -1, so it counts as 1.',
      'LoadBalancerView: frame 0: in `loads`, server "x" does not exist.',
      'LoadBalancerView: frame 0: in `signals`, server "y" does not exist.',
      'LoadBalancerView: frame 0: in `request`, server "z" does not exist.',
      'LoadBalancerView: frame 0: in `request`, client "v" does not exist.',
    ])
    rerender(<LoadBalancerView label="Balancer" servers={[]} frames={[]} />)
    expect(container.textContent).toBe('')
  })
})

describe('the layout', () => {
  const sizes = {
    node: (id: string) =>
      id === BALANCER
        ? { width: 100, height: 60 }
        : id.startsWith('server')
          ? { width: 150, height: 52 }
          : { width: 60, height: 20 },
    label: () => ({ width: 0, height: 0 }),
  }
  const parts = {
    clients: ['x', 'y'],
    servers: ['1', '2', '3', '4', '5', '6'],
    request: { key: 'r', server: '2', nth: 1 },
  }

  it('fits six servers into a phone, and puts the clients above the balancer there', () => {
    const plan = arrangeBalancer(parts, sizes, 320)
    expect(plan.width).toBe(320)
    const [client, balancer] = [plan.nodes.get(clientKey('y')), plan.nodes.get(BALANCER)]
    expect(client?.[1]).toBeLessThan((balancer?.[1] ?? 0) - 60)
    const tops = parts.servers.map((id) => plan.nodes.get(serverKey(id))?.[1] ?? 0)
    tops.slice(1).forEach((y, i) => {
      expect(y - (tops[i] ?? 0)).toBeGreaterThan(52)
    })
    const wide = arrangeBalancer(parts, sizes, 900)
    expect(wide.nodes.get(clientKey('y'))?.[0]).toBeLessThan(
      (wide.nodes.get(BALANCER)?.[0] ?? 0) - 100,
    )
  })

  it('puts the request among the dots of its server, or keeps it at the balancer', () => {
    for (const room of [320, 900]) {
      const plan = arrangeBalancer(parts, sizes, room)
      const end = plan.paths.get(wireOut('2'))?.at(-1)
      expect(Math.abs((plan.nodes.get('r')?.[1] ?? 0) - (end?.[1] ?? 0))).toBeLessThan(2)
      expect(plan.nodes.get('r')?.[0]).toBeGreaterThan(end?.[0] ?? 0)
      expect(plan.paths.get(wireIn('x'))?.length).toBeGreaterThan(1)
      const kept = arrangeBalancer(
        { ...parts, request: { key: 'r', server: undefined, nth: 0 } },
        sizes,
        room,
      )
      expect(kept.nodes.get('r')?.[0]).toBe(kept.nodes.get(BALANCER)?.[0])
    }
  })
})
