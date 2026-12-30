import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type BitFrame, BitView, type BitViewProps } from '.'

export const negative: BitFrame[] = [
  {
    caption: 'This is 5 in eight bits. How do we write -5, when there is nothing but 0 and 1?',
    values: { number: 5 },
  },
  {
    caption: 'The top bit counts as -128 instead of 128. All others stay what they were.',
    values: { number: -128 },
    marks: { active: [7] },
  },
  {
    caption: 'To make 5 into -5, first flip every bit. That gives -6, always one less than wanted.',
    values: { number: -6 },
  },
  {
    caption: 'Then add 1. The result is -5, and adding 5 to it gives 0 with the usual sum.',
    values: { number: -5 },
    marks: { active: [0, 1] },
  },
]

type Lesson = Pick<
  BitViewProps,
  'label' | 'bits' | 'kind' | 'inputs' | 'results' | 'defaultValues'
> & { text: string }

const LESSONS: Record<'test' | 'flip' | 'shift' | 'add', Lesson> = {
  test: {
    text: 'AND lets a bit through only where the mask is 1. That is how a program asks for one flag.',
    label: 'Asking for a flag',
    inputs: [{ id: 'flags' }, { id: 'mask' }],
    results: [{ id: 'both', op: 'AND', from: ['flags', 'mask'] }],
    defaultValues: { flags: 0b10110100, mask: 0b00000100 },
  },
  flip: {
    text: 'XOR flips each bit where the mask is 1, and leaves the others alone.',
    label: 'Flipping flags',
    inputs: [{ id: 'flags' }, { id: 'mask' }],
    results: [{ id: 'flipped', op: 'XOR', from: ['flags', 'mask'] }],
    defaultValues: { flags: 0b10110100, mask: 0b00001111 },
  },
  shift: {
    text: 'One place to the left is worth twice as much, so a shift by two is the same as times 4.',
    label: 'A shift',
    inputs: [{ id: 'a' }],
    results: [{ id: 'moved', op: '<<', by: 2, from: ['a'] }],
    defaultValues: { a: 13 },
  },
  add: {
    text: 'Two ones make a 0 here and a 1 in the next place. What leaves on the left is lost.',
    label: 'A sum',
    inputs: [{ id: 'a' }, { id: 'b' }],
    results: [{ id: 'sum', op: '+', from: ['a', 'b'] }],
    defaultValues: { a: 107, b: 54 },
  },
}

function BitViewDemo() {
  const [lesson, setLesson] = useState<keyof typeof LESSONS>('test')
  const { text, ...shown } = LESSONS[lesson]
  return (
    <div style={{ display: 'grid', gap: 64, width: '100%' }}>
      <div
        style={{
          display: 'grid',
          gap: 56,
          alignItems: 'start',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 400px), 1fr))',
        }}
      >
        <Player frames={negative} label="Less than nothing">
          <BitView label="A signed number" kind="signed" frames={negative} />
        </Player>
        <div style={{ display: 'grid', gap: 20 }}>
          <SegmentedControl
            label="operation"
            options={[
              { value: 'test', label: 'AND' },
              { value: 'flip', label: 'XOR' },
              { value: 'shift', label: 'shift' },
              { value: 'add', label: 'add' },
            ]}
            value={lesson}
            onValueChange={setLesson}
          />
          <BitView key={lesson} {...shown} />
          <p style={{ margin: 0 }}>{text}</p>
        </div>
      </div>
      <BitView label="A number with a fraction" kind="float" defaultValues={{ number: 0.1 }} />
    </div>
  )
}

export default {
  title: 'BitView',
  order: 114.5,
  wide: true,
  note: 'A number as bits that a reader flips. For flags and masks, numbers below zero, and what a float really holds.',
  code: `<BitView
  label="Is the flag set?"
  inputs={[{ id: 'flags' }, { id: 'mask' }]}
  results={[{ id: 'both', op: 'AND', from: ['flags', 'mask'] }]}
  defaultValues={{ flags: 0b1011, mask: 0b0010 }}
/>`,
  Demo: BitViewDemo,
} satisfies Demo
