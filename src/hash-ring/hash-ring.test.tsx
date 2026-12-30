import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Player } from '../player'
import { HashRing, type HashRingFrame, type HashRingProps } from '.'
import { fruit, placed, story } from './hash-ring.demo'

const ring: Pick<HashRingProps, 'label' | 'servers' | 'keys'> = {
  label: 'Caches',
  servers: [
    { id: 'a', label: 'oslo', at: 100 },
    { id: 'b', label: 'lima', at: 200 },
    { id: 'c', label: 'cairo', at: 300 },
  ],
  keys: [
    { id: 'tea', at: 50 },
    { id: 'milk', at: 150 },
    { id: 'rice', at: 160 },
    { id: 'salt', at: 250 },
  ],
}
const rows = () => screen.queryAllByRole('listitem').map((item) => item.textContent)
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const said = () => screen.getByRole('status').textContent

afterEach(() => vi.restoreAllMocks())

function Page() {
  const [ids, setIds] = useState<string[]>(['a'])
  return <HashRing {...ring} label="Mine" running={ids} onRunningChange={setIds} />
}

describe('HashRing', () => {
  it('lets the reader take a server away and bring it back, also with the keyboard', async () => {
    const onRunningChange = vi.fn()
    render(<HashRing {...ring} onRunningChange={onRunningChange} />)
    expect(screen.getByRole('figure', { name: 'Caches' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Servers' })).toBeTruthy()
    expect(said()).toBe('4 keys on 3 servers')
    expect(rows()).toEqual(['oslo: tea', 'lima: milk, rice', 'cairo: salt'])

    await press('lima')
    expect(screen.getByRole('button', { name: 'lima' }).getAttribute('aria-pressed')).toBe('false')
    expect(said()).toBe('2 of 4 keys moved')
    expect(rows()).toEqual(['oslo: tea', 'cairo: milk from lima, rice from lima, salt'])
    await userEvent.keyboard(' ')
    expect(said()).toBe('2 of 4 keys moved')
    expect(rows()).toEqual(['oslo: tea', 'lima: milk from cairo, rice from cairo', 'cairo: salt'])
    expect(onRunningChange.mock.calls).toEqual([[['a', 'c']], [['a', 'b', 'c']]])
  })

  it('says it when nobody has the keys', async () => {
    render(<HashRing {...ring} defaultRunning={['a']} />)
    expect(rows()).toEqual(['oslo: milk, rice, salt, tea'])
    await press('oslo')
    expect(said()).toBe('0 of 4 keys moved')
    expect(rows()).toEqual(['no server: tea, milk, rice, salt'])
  })

  it('leaves the servers to the page when they are given', async () => {
    const { rerender } = render(<HashRing {...ring} running={['a', 'b']} />)
    await press('cairo')
    expect(rows()).toHaveLength(2)
    rerender(<HashRing {...ring} running={['a', 'b', 'c']} />)
    expect(said()).toBe('1 of 4 keys moved')
    expect(rows()).toContain('cairo: salt from oslo')
    rerender(<Page />)
    await press('lima')
    expect(said()).toBe('2 of 4 keys moved')
  })

  it('counts what moves when the servers get more places', () => {
    const { rerender } = render(<HashRing {...ring} />)
    rerender(<HashRing {...ring} virtualNodes={4} />)
    const [, moved] = /^(\d) of 4 keys moved$/.exec(said() ?? '') ?? []
    expect(Number(moved)).toBe(rows().join().split('from').length - 1)
  })

  it('plays frames, and counts the same however the reader gets to a step', () => {
    const view = (step: number) => (
      <HashRing label="Story" servers={placed} keys={fruit} frames={story} step={step} />
    )
    const { rerender } = render(view(0))
    expect(screen.queryByRole('button')).toBeNull()
    const counts = [
      '12 keys on 3 servers',
      '12 keys on 3 servers',
      '2 of 12 keys moved',
      '12 keys on 4 servers',
      '4 of 12 keys moved',
      '7 of 12 keys moved',
      '4 of 12 keys moved',
    ]
    for (const step of [0, 1, 2, 3, 4, 5, 6, 2, 4, 0]) {
      act(() => rerender(view(step)))
      expect(screen.getByText(counts[step] ?? '')).toBeTruthy()
    }
    act(() => rerender(view(1)))
    expect(rows()).toContain('B: plum (active), fig, lime, pear')
    act(() => rerender(view(3)))
    expect(rows()).toContain('B (wrong): plum, fig, lime, pear')
    act(() => rerender(view(5)))
    // Four for everyone, as the caption says.
    expect(rows().map((row) => row?.split(',').length)).toEqual([4, 4, 4])
  })

  it('follows the player, and keeps to the words of the page', async () => {
    const frames: HashRingFrame[] = [
      { caption: 'All.', servers: ['a', 'b', 'c'], keys: ['tea', 'milk'] },
      { caption: 'One less.', servers: ['a', 'c'], marks: { wrong: ['c'] } },
    ]
    render(
      <Player label="Loss" frames={frames}>
        <HashRing
          {...ring}
          frames={frames}
          markLabels={{ wrong: 'slow' }}
          labels={{ from: (server) => `was on ${server}` }}
        />
      </Player>,
    )
    expect(rows()).toEqual(['oslo: tea', 'lima: milk', 'cairo: no keys'])
    await press('Step forward')
    expect(rows()).toEqual(['oslo: tea', 'cairo (slow): milk was on lima, rice, salt'])
  })

  it('tells the frame in the words of `describe` instead of the list', () => {
    render(
      <HashRing
        {...ring}
        frames={[{ caption: 'All.', servers: ['a'] }]}
        describe={({ servers }) => `Only ${servers}.`}
      />,
    )
    expect(rows()).toEqual([])
    expect(screen.getByText('Only a.')).toBeTruthy()
  })

  it('draws what it can of a wrong ring, and warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const broken = () => (
      <HashRing
        label="Broken"
        servers={[{ id: 'a', at: Number.NaN }, { id: 'a' }]}
        keys={[{ id: 'k' }]}
        frames={[{ caption: '', servers: ['a', 'z'], keys: ['k', 'q'], marks: { active: ['x'] } }]}
      />
    )
    const { rerender } = render(broken())
    rerender(broken())
    expect(rows()).toEqual(['a: k'])
    expect(warn.mock.calls.flat().toSorted()).toEqual([
      'HashRing: `at` of "a" is not a number.',
      'HashRing: frame 0: in `keys`, key "q" does not exist.',
      'HashRing: frame 0: in `marks`, server or key "x" does not exist.',
      'HashRing: frame 0: in `servers`, server "z" does not exist.',
      'HashRing: there is more than one "a", so give each an id of its own.',
    ])
  })

  it('counts all keys when there are too many to draw', () => {
    const keys = Array.from({ length: 1000 }, (_, i) => ({ id: `k${i}` }))
    const start = performance.now()
    render(<HashRing label="Many" servers={ring.servers} keys={keys} className="mine" />)
    expect(performance.now() - start).toBeLessThan(2000)
    expect(said()).toBe('1000 keys on 3 servers, 920 of them not drawn')
    expect(rows()[0]).toMatch(/ and \d+ more$/)
    expect(screen.getByRole('figure').className).toBe('dz-picture dz-hash-ring mine')
  })

  it('stands empty', () => {
    render(<HashRing label="Nothing" servers={[]} keys={[]} />)
    expect(said()).toBe('0 keys on 0 servers')
    expect(rows()).toEqual(['no server: no keys'])
  })
})
