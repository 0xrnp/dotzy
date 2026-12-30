import { describe, expect, it } from 'vitest'
import { type BalancedServer, type BalanceInput, balanceRequests, balancerFrames } from './balance'

const three: BalancedServer[] = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
const every = (count: number, apart: number, takes: number) =>
  Array.from({ length: count }, (_, i) => ({ at: i * apart, takes }))
const run = (input: Partial<BalanceInput>) =>
  balanceRequests({ servers: three, rule: 'round-robin', requests: every(6, 1, 0.5), ...input })
const order = (input: Partial<BalanceInput>) =>
  run(input)
    .map(({ server = '-' }) => server)
    .join('')
const sharesOf = (input: Partial<BalanceInput>) => {
  const shares: Record<string, number> = {}
  for (const { server = '-' } of run(input)) shares[server] = (shares[server] ?? 0) + 1
  return shares
}

describe('the rules', () => {
  it('takes turns', () => {
    expect(order({})).toBe('abcabc')
  })

  it('shares by weight, without a row of requests for the heavy one', () => {
    const servers = [{ id: 'a', weight: 5 }, { id: 'b' }, { id: 'c' }]
    expect(order({ servers, rule: 'weighted', requests: every(7, 1, 1) })).toBe('aabacaa')
    const parts = [
      { id: 'a', weight: 0.1 },
      { id: 'b', weight: 0.2 },
      { id: 'c', weight: 0.7 },
    ]
    expect(sharesOf({ servers: parts, rule: 'weighted', requests: every(10_000, 1, 1) })).toEqual({
      a: 1000,
      b: 2000,
      c: 7000,
    })
  })

  it('gives to the one with the fewest open requests, and takes turns when some have as many', () => {
    expect(order({ rule: 'least-connections' })).toBe('abcabc')
    expect(order({ rule: 'least-connections', slow: { b: 100 } })).toBe('abcaca')
  })

  it('sees a request as finished exactly when it ends', () => {
    const requests = [
      { at: 0.1, takes: 0.2 },
      { at: 0.1, takes: 9 },
      { at: 0.3, takes: 1 },
    ]
    // As plain numbers 0.1 + 0.2 is more than 0.3.
    expect(order({ servers: three.slice(0, 2), rule: 'least-connections', requests })).toBe('aba')
  })

  it('draws the same servers for the same seed, and about as many for each', () => {
    const requests = every(3000, 1, 1)
    const input = { rule: 'random', requests, seed: 7 } as const
    expect(order(input)).toBe(order(input))
    expect(order(input)).not.toBe(order({ ...input, seed: 8 }))
    for (const share of Object.values(sharesOf(input)))
      expect(Math.abs(share - 1000)).toBeLessThan(100)
  })

  it('sends a key to the same server, and moves only the keys of a lost one', () => {
    const requests = Array.from({ length: 300 }, (_, i) => ({ at: i, takes: 1, key: `k${i % 60}` }))
    const input = { rule: 'hash', requests } as const
    const before = run(input)
    for (const { request, server } of before) expect(server).toBe(before[request % 60]?.server)
    const after = run({
      ...input,
      servers: [{ id: 'a' }, { id: 'b', signal: 'down' }, { id: 'c' }],
    })
    before.forEach(({ server }, i) => {
      if (server === 'b') expect(after[i]?.server).not.toBe('b')
      else expect(after[i]?.server).toBe(server)
    })
  })
})

describe('servers that are not there', () => {
  it('breaks off the work of a server that fails, and gives it more when it is back', () => {
    const all = run({
      requests: every(9, 1, 1.5),
      changes: [
        { at: 1.2, server: 'b', signal: 'failed' },
        { at: 5, server: 'b', signal: 'idle' },
      ],
    })
    expect(all.map(({ server }) => server).join('')).toBe('abcacabca')
    expect(all[1]).toEqual({ request: 1, at: 1, server: 'b', ends: 1.2, lost: true })
    expect(all.filter(({ lost }) => lost)).toHaveLength(1)
  })

  it('does not lose what ends in the moment of the failure', () => {
    const changes = [{ at: 0.5, server: 'a', signal: 'down' }] as const
    expect(run({ changes })[0]).toEqual({ request: 0, at: 0, server: 'a', ends: 0.5 })
  })

  it('does not give a weighted server everything it missed when it comes back', () => {
    const changes = [
      { at: 0, server: 'b', signal: 'down' },
      { at: 10, server: 'b', signal: 'live' },
    ] as const
    const after = order({ rule: 'weighted', requests: every(16, 1, 0.5), changes }).slice(10)
    expect(after.split('b')).toHaveLength(3)
  })

  it('lets an open one finish, but gives it nothing new', () => {
    const changes = [{ at: 0.2, server: 'a', signal: 'open' }] as const
    expect(order({ changes })).toBe('abcbcb')
    expect(run({ changes })[0]).toEqual({ request: 0, at: 0, server: 'a', ends: 0.5 })
  })

  it('refuses requests when all are down, or none is there', () => {
    const changes = three.map(({ id }) => ({ at: 2, server: id, signal: 'down' }) as const)
    for (const rule of [
      'round-robin',
      'weighted',
      'least-connections',
      'random',
      'hash',
    ] as const) {
      expect(order({ rule, changes }).slice(2)).toBe('----')
      expect(order({ rule, servers: [] })).toBe('------')
    }
    expect(run({ servers: [] })[0]).toEqual({ request: 0, at: 0 })
  })

  it('gives nothing to a weight of 0, whatever the rule', () => {
    const servers = [{ id: 'a', weight: 0 }, { id: 'b' }]
    for (const rule of [
      'round-robin',
      'weighted',
      'least-connections',
      'random',
      'hash',
    ] as const) {
      expect(sharesOf({ rule, servers })).toEqual({ b: 6 })
      expect(sharesOf({ rule, servers: [{ id: 'a', weight: 0 }] })).toEqual({ '-': 6 })
    }
    expect(
      sharesOf({ rule: 'weighted', servers: [{ id: 'a', weight: Number.NaN }, { id: 'b' }] }),
    ).toEqual({ a: 3, b: 3 })
  })
})

it('goes by time, not by the order of the list, and leaves out what has no time', () => {
  const requests = [
    { at: 2, takes: 1 },
    { at: Number.NaN, takes: 1 },
    { at: 1, takes: 1 },
  ]
  expect(run({ requests }).map(({ request, server }) => [request, server])).toEqual([
    [2, 'a'],
    [0, 'b'],
  ])
})

it('is quick with many requests that never end', () => {
  expect(sharesOf({ rule: 'least-connections', requests: every(30_000, 0.001, 1e6) })).toEqual({
    a: 10_000,
    b: 10_000,
    c: 10_000,
  })
})

it('makes a frame for the start, each request, each change and the end', () => {
  const frames = balancerFrames({
    servers: [{ id: 'a', label: 'App' }],
    rule: 'round-robin',
    requests: [
      { at: 0, takes: 5, from: 'web' },
      { at: 2, takes: 1 },
    ],
    changes: [{ at: 1, server: 'a', signal: 'failed' }],
  })
  expect(frames).toEqual([
    { caption: 'No request has come yet.', loads: { a: { open: 0, done: 0 } } },
    {
      caption: 'At 0 s a request goes to App.',
      loads: { a: { open: 1, done: 0 } },
      signals: {},
      request: { from: 'web', server: 'a' },
    },
    {
      caption: 'At 1 s App fails.',
      loads: { a: { open: 0, done: 0, lost: 1 } },
      signals: { a: 'failed' },
    },
    {
      caption: 'At 2 s a request comes, but no server can take it.',
      loads: { a: { open: 0, done: 0, lost: 1 } },
      signals: { a: 'failed' },
      refused: 1,
      request: {},
    },
    {
      caption: 'All requests are finished.',
      loads: { a: { open: 0, done: 0, lost: 1 } },
      signals: { a: 'failed' },
      refused: 1,
    },
  ])
  expect(balancerFrames({ servers: [], rule: 'random', requests: [] })).toHaveLength(1)
})
