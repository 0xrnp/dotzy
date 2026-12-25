import { useMemo, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { type DiffFile, DiffReview } from '.'

const files: DiffFile[] = [
  {
    path: 'src/invoice/day.ts',
    language: 'ts',
    diff: `@@ -4,9 +4,8 @@ import { parse } from './parse'
 
 /** The day that stands on the invoice. */
 export function dayOf(invoice: Invoice): string {
-  const time = new Date(invoice.day)
-  return time.toLocaleDateString('en', { timeZone: 'UTC' })
+  // A day has no time zone, so it never becomes a \`Date\`.
+  return invoice.day.slice(0, 10)
 }
 
 export const isLate = (invoice: Invoice, today: string) =>
@@ -31,6 +30,10 @@ export function sortByDay(invoices: Invoice[])
   return invoices.toSorted((a, b) => a.day.localeCompare(b.day))
 }
 
+export function isSameDay(a: Invoice, b: Invoice) {
+  return dayOf(a) === dayOf(b)
+}
+
 export function total(invoices: Invoice[]) {
   return invoices.reduce((sum, { amount }) => sum + amount, 0)
 }`,
  },
  {
    path: 'src/invoice/day.test.ts',
    language: 'ts',
    diff: `@@ -0,0 +1,5 @@
+import { dayOf } from './day'
+
+it('is the same day in Lima', () => {
+  expect(dayOf({ day: '2026-06-01', amount: 40 })).toBe('2026-06-01')
+})`,
  },
  { path: 'docs/invoices.md', was: 'docs/invoice.md', diff: '' },
]

/** A large change: 2,000 lines in 40 files. */
const large = () =>
  Array.from(
    { length: 40 },
    (_, file): DiffFile => ({
      path: `src/words/part-${file + 1}.ts`,
      language: 'ts',
      diff: Array.from({ length: 5 }, (_, part) => {
        const from = part * 40 + 1
        const lines = Array.from(
          { length: 5 },
          (_, i) =>
            `-  word${part}${i}: 'old ${file} ${i}',\n+  word${part}${i}: 'new ${file} ${i}',`,
        )
        return `@@ -${from},7 +${from},7 @@ export const words = {\n   first: 1,\n${lines.join('\n')}\n   last: 2,`
      }).join('\n'),
    }),
  )

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function DiffReviewDemo() {
  const [isLarge, setLarge] = useState(false)
  const [fails, setFails] = useState(false)
  const many = useMemo(large, [])
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <DiffReview
        key={isLarge ? 'large' : 'small'}
        label="Fix the day on invoices"
        files={isLarge ? many : files}
        onDecide={async () => {
          await wait(500)
          if (fails) throw new Error('No connection')
        }}
        onDecideError={() => {}}
      />
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <Button variant="quiet" onClick={() => setLarge(!isLarge)}>
          {isLarge ? 'the small change' : 'a change of 2,000 lines'}
        </Button>
        <Button variant="quiet" onClick={() => setFails(!fails)}>
          {fails ? 'let it save' : 'let saving fail'}
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'DiffReview',
  order: 105.9,
  wide: true,
  note: 'What an agent changed. Accept or refuse each part, with the keyboard or a thumb.',
  code: '<DiffReview files={[{ path: "day.ts", language: "ts", diff }]} onDecide={save} />',
  Demo: DiffReviewDemo,
} satisfies Demo
