import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Field } from '../field'
import { NumberField } from '../number-field'
import { Player } from '../player'
import { type ArrayFrame, ArrayView } from '.'

/** Binary search in sorted values. */
export function searchFrames(values: readonly number[], target: number): ArrayFrame[] {
  let lo = 0
  let hi = values.length - 1
  const frame = (caption: string, more: Partial<ArrayFrame> = {}): ArrayFrame => ({
    caption,
    values,
    pointers: { lo, hi },
    ranges: [{ from: lo, to: hi, label: 'still possible' }],
    ...more,
    marks: { muted: values.flatMap((_, i) => (i < lo || i > hi ? [i] : [])), ...more.marks },
  })

  const frames = [
    frame(`Find ${target}. The values are sorted, so \`lo\` and \`hi\` can close in on it.`),
  ]
  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2)
    const value = values[mid] ?? Number.NaN
    const look = { pointers: { lo, mid, hi } }
    frames.push(
      frame(`Look at the middle of what is left: index ${mid} holds ${value}.`, {
        ...look,
        marks: { active: [mid] },
      }),
    )
    if (value === target) {
      const looks = frames.length / 2
      frames.push(
        frame(
          `Found ${target} at index ${mid}, after ${looks} of at most ${Math.ceil(Math.log2(values.length + 1))} looks.`,
          { ...look, marks: { done: [mid] }, ranges: [] },
        ),
      )
      return frames
    }
    if (value < target) {
      lo = mid + 1
      frames.push(
        frame(`${value} is less than ${target}, so it is not here or to the left. Move \`lo\`.`),
      )
    } else {
      hi = mid - 1
      frames.push(
        frame(`${value} is more than ${target}, so it is not here or to the right. Move \`hi\`.`),
      )
    }
  }
  frames.push(frame(`\`lo\` has passed \`hi\`. Nothing is left, so ${target} is not in the array.`))
  return frames
}

/** Insertion sort: the left part is always sorted, and grows by one item at a time. */
export function sortFrames(input: readonly number[]): ArrayFrame[] {
  const values = [...input]
  const sorted = (count: number) => Array.from({ length: count }, (_, i) => i)
  const frames: ArrayFrame[] = [
    {
      caption: `One item alone is always sorted, so start with ${values[0]}.`,
      values: [...values],
      marks: { done: [0] },
    },
  ]
  for (let i = 1; i < values.length; i++) {
    const value = values[i] ?? 0
    frames.push({
      caption: `Take ${value}. Everything to the left of it is sorted.`,
      values: [...values],
      marks: { done: sorted(i), active: [i] },
    })
    let at = i
    while (at > 0 && (values[at - 1] ?? 0) > value) at--
    if (at === i) continue
    values.splice(i, 1)
    values.splice(at, 0, value)
    frames.push({
      caption: `${values[at + 1]} is the first one that is larger, so ${value} goes before it.`,
      values: [...values],
      marks: { done: sorted(i + 1), active: [at] },
    })
  }
  frames.push({
    caption: 'No items are left on the right, so all of it is sorted.',
    values: [...values],
    marks: { done: sorted(values.length) },
  })
  return frames
}

const PAIRS: Record<string, string> = { ')': '(', ']': '[', '}': '{' }

/** Checks that every bracket is closed, and in the right order. */
export function bracketFrames(text: string): ArrayFrame[] {
  const open: string[] = []
  const frames: ArrayFrame[] = [
    { caption: `Are the brackets in \`${text}\` right? Read from left to right.`, values: [] },
  ]
  for (const letter of text) {
    if (Object.values(PAIRS).includes(letter)) {
      open.push(letter)
      frames.push({
        caption: `\`${letter}\` opens. Put it on top, because it has to close first.`,
        values: [...open],
        marks: { active: [open.length - 1] },
      })
    }
    const partner = PAIRS[letter]
    if (!partner) continue
    if (open.at(-1) !== partner) {
      const top = open.at(-1)
      frames.push({
        caption: top
          ? `\`${letter}\` closes a \`${partner}\`, but \`${top}\` is on top. The order is wrong.`
          : `\`${letter}\` closes a \`${partner}\`, but nothing is open. That is wrong.`,
        values: [...open],
        marks: { wrong: top ? [open.length - 1] : [] },
      })
      return frames
    }
    open.pop()
    frames.push({
      caption: `\`${letter}\` closes the \`${partner}\` on top, so take that one off.`,
      values: [...open],
    })
  }
  frames.push({
    caption:
      open.length > 0
        ? `The text ends, but \`${open.at(-1)}\` was never closed.`
        : 'The text ends and nothing is open. All brackets are right.',
    values: [...open],
    marks: { wrong: open.map((_, i) => i) },
  })
  return frames
}

const sorted = [2, 5, 8, 12, 16, 23, 38, 56, 72, 91]

function ArrayViewDemo() {
  const [target, setTarget] = useState(23)
  const [text, setText] = useState('{[()]}(')
  const search = searchFrames(sorted, target)
  const brackets = bracketFrames(text)
  return (
    <div style={{ width: '100%', display: 'grid', gap: 48 }}>
      <div style={{ display: 'grid', gap: 20 }}>
        <div style={{ maxWidth: 240 }}>
          <NumberField
            label="number to find"
            value={target}
            onValueChange={(value) => setTarget(value ?? 0)}
          />
        </div>
        <Player key={target} frames={search} label="Binary search">
          <ArrayView label="Binary search" frames={search} />
        </Player>
      </div>
      <div
        style={{
          display: 'grid',
          gap: 48,
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
        }}
      >
        <Player frames={sorting} label="Insertion sort">
          <ArrayView label="Insertion sort" frames={sorting} markLabels={{ done: 'sorted' }} />
        </Player>
        <div style={{ display: 'grid', gap: 20 }}>
          <Field label="brackets to check" value={text} maxLength={12} onValueChange={setText} />
          <Player key={text} frames={brackets} label="Checking brackets">
            <ArrayView label="Open brackets" kind="stack" frames={brackets} />
          </Player>
        </div>
      </div>
    </div>
  )
}

const sorting = sortFrames([5, 2, 8, 2, 1, 9])

export default {
  title: 'ArrayView',
  order: 111,
  wide: true,
  note: 'An array, stack or queue, one step at a time. Items keep their identity, so a swap is seen as a swap.',
  code: '<Player frames={frames}><ArrayView label="Binary search" frames={frames} /></Player>',
  Demo: ArrayViewDemo,
} satisfies Demo
