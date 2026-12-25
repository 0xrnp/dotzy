import { useMemo, useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl } from '../toggle'
import { Trace, type TraceSpan } from '.'

/** Paying for a cart. The card service is asked twice, because its first answer never came. */
const checkout: readonly TraceSpan[] = [
  { id: 'a', label: 'POST /checkout', service: 'gateway', start: 0, end: 842 },
  { id: 'b', parent: 'a', label: 'check session', service: 'accounts', start: 6, end: 31 },
  { id: 'c', parent: 'b', label: 'GET session:81f2', service: 'cache', start: 11, end: 13.4 },
  { id: 'd', parent: 'a', label: 'place order', service: 'orders', start: 38, end: 816 },
  { id: 'e', parent: 'd', label: 'load cart', service: 'orders', start: 44, end: 92 },
  { id: 'f', parent: 'e', label: 'select cart_items', service: 'orders-db', start: 47, end: 61 },
  { id: 'g', parent: 'e', label: 'select prices', service: 'orders-db', start: 63, end: 89 },
  { id: 'h', parent: 'd', label: 'reserve stock', service: 'stock', start: 98, end: 214 },
  { id: 'i', parent: 'h', label: 'update shelves', service: 'stock-db', start: 105, end: 208 },
  { id: 'j', parent: 'd', label: 'price delivery', service: 'delivery', start: 98, end: 171 },
  { id: 'k', parent: 'd', label: 'charge card', service: 'payments', start: 221, end: 742 },
  {
    id: 'l',
    parent: 'k',
    label: 'POST /charges',
    service: 'card network',
    start: 228,
    end: 478,
    signal: 'failed',
  },
  {
    id: 'm',
    parent: 'k',
    label: 'wait, then try again',
    service: 'payments',
    start: 478,
    end: 528,
  },
  { id: 'n', parent: 'k', label: 'POST /charges', service: 'card network', start: 528, end: 734 },
  { id: 'o', parent: 'd', label: 'insert order', service: 'orders-db', start: 748, end: 809 },
  { id: 'p', parent: 'a', label: 'send receipt', service: 'email', start: 819, end: 1010 },
]

/** The same numbers every time, so the page is the same from a server. */
function numbers(seed: number) {
  let state = seed
  return () => {
    state = (state * 48271) % 2147483647
    return state / 2147483647
  }
}

/** A nightly job: pages of customers, each with questions to the database, some of them at once. */
function bigTrace(count: number): TraceSpan[] {
  const next = numbers(7)
  const spans: TraceSpan[] = []
  const add = (parent: string | undefined, label: string, service: string, start: number) => {
    const span: TraceSpan = { id: `s${spans.length}`, parent, label, service, start, end: start }
    spans.push(span)
    return span
  }
  const job = add(undefined, 'nightly invoices', 'billing', 0)
  let now = 4
  for (let page = 1; spans.length < count; page++) {
    const one = add(job.id, `page ${page}`, 'billing', now)
    now += 1 + next() * 2
    for (let i = 0; i < 6 && spans.length < count; i++) {
      const customer = add(one.id, `invoice ${(page - 1) * 6 + i + 1}`, 'billing', now)
      const read = add(customer.id, 'select usage', 'usage-db', now + 0.4)
      read.end = read.start + 2 + next() * 18
      const rates = add(customer.id, 'get rates', 'cache', now + 0.5)
      rates.end = rates.start + 0.3 + next()
      const write = add(customer.id, 'insert invoice', 'billing-db', read.end + 0.6)
      write.end = write.start + 1 + next() * 6
      customer.end = write.end + 0.5
      now = customer.end + 0.2
    }
    one.end = now
  }
  job.end = now + 3
  return spans.slice(0, count)
}

const sizes = { one: 'one checkout', many: '2,000 spans' } as const
type Size = keyof typeof sizes

function TraceDemo() {
  const [size, setSize] = useState<Size>('one')
  const [span, setSpan] = useState<TraceSpan>()
  const spans = useMemo(() => (size === 'one' ? checkout : bigTrace(2000)), [size])
  return (
    <div style={{ width: '100%', minWidth: 0, display: 'grid', gap: 20 }}>
      <p style={{ margin: 0, maxWidth: '68ch' }}>
        The lit wire is what the answer waited for. To make this request faster, make something on
        it faster. The rest ran beside it and held nothing up.
      </p>
      <SegmentedControl
        label="Trace"
        options={(Object.keys(sizes) as Size[]).map((value) => ({ value, label: sizes[value] }))}
        value={size}
        onValueChange={setSize}
        style={{ maxWidth: 360 }}
      />
      <Trace
        key={size}
        label={size === 'one' ? 'Paying for a cart' : 'Nightly invoices'}
        spans={spans}
        onSelect={(_, chosen) => setSpan(chosen)}
      />
      <p role="status" style={{ margin: 0, minHeight: '1.5em', color: 'var(--dz-quiet)' }}>
        {span
          ? `${span.label} in ${span.service} began ${Math.round(span.start)} ms after the start.`
          : 'Press a span to read about it.'}
      </p>
    </div>
  )
}

export default {
  title: 'Trace',
  order: 41.2,
  wide: true,
  note: 'One request as spans of time. The critical path is found for you and lit. Fold what you do not need, walk through it with the arrow keys, and give it thousands.',
  code: "<Trace label=\"checkout\" spans={[{ id: 'a', label: 'POST /checkout', start: 0, end: 842 }, { id: 'b', parent: 'a', label: 'charge card', start: 221, end: 742 }]} />",
  Demo: TraceDemo,
} satisfies Demo
