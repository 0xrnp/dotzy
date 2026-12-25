import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { CodeBlock } from '../code-block'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type MemoryFrame, MemoryView } from '.'

interface Line extends MemoryFrame {
  /** The line of the program that runs, counted from 1. */
  line: number
}

interface Story {
  code: string
  nothing: string
  frames: Line[]
}

const text = (letters: string) => ({
  id: 'text',
  label: 'letters',
  fields: [{ name: 'bytes', value: letters }],
})

/** One owner, one free. */
const rust: Story = {
  code: `fn main() {
    let a = String::from("tea");
    let b = a;
    show(&b);
}

fn show(name: &String) {
    println!("{name}");
}`,
  nothing: 'None',
  frames: [
    {
      line: 2,
      caption:
        'A `String` can grow, so its letters are on the heap. `a` stands on the stack, with a pointer to them and their length. `a` is their owner.',
      stack: [{ name: 'main', vars: [{ name: 'a', value: 'len 3', to: 'text' }] }],
      heap: [text('tea')],
    },
    {
      line: 3,
      caption:
        'This is a move. Only the pointer and the length go to `b`, and the letters stay where they are. From here on the compiler lets nobody use `a`.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', value: 'moved' },
            { name: 'b', value: 'len 3', to: 'text' },
          ],
        },
      ],
      heap: [text('tea')],
      marks: { muted: ['main.a'] },
    },
    {
      line: 8,
      caption:
        '`&b` lends it out. `name` points at `b` and may read through it, but `b` is still the owner.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', value: 'moved' },
            { name: 'b', value: 'len 3', to: 'text' },
          ],
        },
        { name: 'show', vars: [{ name: 'name', to: 'main.b' }] },
      ],
      heap: [text('tea')],
      marks: { muted: ['main.a'] },
    },
    {
      line: 4,
      caption:
        '`show` returns and its part of the stack is gone. It owned nothing, so nothing is freed.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', value: 'moved' },
            { name: 'b', value: 'len 3', to: 'text' },
          ],
        },
      ],
      heap: [text('tea')],
      marks: { muted: ['main.a'] },
    },
    {
      line: 5,
      caption:
        '`main` ends, and with it the owner. Rust frees the letters by itself, once: `b` owned them, and `a` did not any more.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', value: 'moved' },
            { name: 'b', value: 'dropped' },
          ],
        },
      ],
      heap: [{ ...text('tea'), freed: true }],
      marks: { muted: ['main.a', 'main.b'] },
    },
  ],
}

const count = (value: number) => ({ id: 'n', label: 'int', fields: [{ name: 'n', value }] })

/** The compiler decides where a variable lives, and the garbage collector when it goes. */
const go: Story = {
  code: `//go:noinline
func newCount() *int {
	n := 1
	return &n
}

func main() {
	p := newCount()
	*p = 2
	p = nil
}`,
  nothing: 'nil',
  frames: [
    {
      line: 8,
      caption:
        '`main` calls `newCount`, which gets its own part of the stack. The comment above it keeps Go from building such a short function into `main`.',
      stack: [{ name: 'main' }, { name: 'newCount' }],
    },
    {
      line: 4,
      caption:
        '`newCount` returns a pointer to `n`. The compiler has seen that `n` is needed for longer than this call, so it put `n` on the heap from the start.',
      stack: [{ name: 'main' }, { name: 'newCount', vars: [{ name: '&n', to: 'n' }] }],
      heap: [count(1)],
    },
    {
      line: 8,
      caption:
        'The call is over and its part of the stack is gone, but `n` is still there. Now `p` points at it.',
      stack: [{ name: 'main', vars: [{ name: 'p', to: 'n' }] }],
      heap: [count(1)],
    },
    {
      line: 9,
      caption: '`*p` is what `p` points at, so this writes to the heap.',
      stack: [{ name: 'main', vars: [{ name: 'p', to: 'n' }] }],
      heap: [count(2)],
      marks: { active: ['n.n'] },
    },
    {
      line: 10,
      caption: 'Now nothing points at `n`, so no code can ever reach it again.',
      stack: [{ name: 'main', vars: [{ name: 'p', to: null }] }],
      heap: [count(2)],
      marks: { muted: ['n'] },
    },
    {
      line: 10,
      caption:
        'At some later time the garbage collector notices that, and frees it. In Go nobody has to do it by hand.',
      stack: [{ name: 'main', vars: [{ name: 'p', to: null }] }],
      heap: [],
    },
  ],
}

const number = (value: string | number) => ({
  id: 'block',
  label: 'int',
  fields: [{ name: 'value', value }],
})

/** Freeing a block does not change the pointers to it. */
const c: Story = {
  code: `int main(void) {
    int *a = malloc(sizeof *a);
    *a = 7;
    int *b = a;
    free(a);
    a = NULL;
    printf("%d\\n", *b);
}`,
  nothing: 'NULL',
  frames: [
    {
      line: 2,
      caption:
        '`malloc` finds a free block on the heap that is large enough for one `int`, and `a` points at it. What is in it is not defined yet.',
      stack: [{ name: 'main', vars: [{ name: 'a', to: 'block' }] }],
      heap: [number('?')],
    },
    {
      line: 3,
      caption: '`*a` is what `a` points at. The 7 goes into the block.',
      stack: [{ name: 'main', vars: [{ name: 'a', to: 'block' }] }],
      heap: [number(7)],
      marks: { active: ['block.value'] },
    },
    {
      line: 4,
      caption: 'This copies the pointer, not the block. Now two pointers lead to the same place.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', to: 'block' },
            { name: 'b', to: 'block' },
          ],
        },
      ],
      heap: [number(7)],
    },
    {
      line: 5,
      caption:
        '`free` gives the block back, but it changes no pointer. Both still hold the old address: they dangle.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', to: 'block' },
            { name: 'b', to: 'block' },
          ],
        },
      ],
      heap: [{ ...number(7), freed: true }],
    },
    {
      line: 6,
      caption: 'Setting `a` to `NULL` makes `a` safe to check. Nobody has told `b`.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', to: null },
            { name: 'b', to: 'block' },
          ],
        },
      ],
      heap: [{ ...number(7), freed: true }],
    },
    {
      line: 7,
      caption:
        'Reading through `b` is a use after free. C does not say what happens: it may print 7, print anything else, or crash, and tomorrow something different.',
      stack: [
        {
          name: 'main',
          vars: [
            { name: 'a', to: null },
            { name: 'b', to: 'block' },
          ],
        },
      ],
      heap: [{ ...number(7), freed: true }],
      marks: { wrong: ['main.b'] },
    },
  ],
}

export const stories = { rust, go, c }
type Language = keyof typeof stories

function MemoryViewDemo() {
  const [language, setLanguage] = useState<Language>('rust')
  const { code, nothing, frames } = stories[language]
  return (
    <div style={{ width: '100%', display: 'grid', gap: 28 }}>
      <SegmentedControl
        label="language"
        value={language}
        onValueChange={setLanguage}
        options={[
          { value: 'rust', label: 'Rust' },
          { value: 'go', label: 'Go' },
          { value: 'c', label: 'C' },
        ]}
      />
      <Player key={language} label="A small program" frames={frames}>
        {(step) => (
          <div
            style={{
              display: 'grid',
              gap: 32,
              alignItems: 'start',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
            }}
          >
            <CodeBlock
              code={code}
              language={language}
              lineNumbers
              highlightLines={[frames[step]?.line ?? 1]}
            />
            <MemoryView label="Stack and heap" words={{ nothing }} frames={frames} />
          </div>
        )}
      </Player>
    </div>
  )
}

export default {
  title: 'MemoryView',
  order: 116.4,
  wide: true,
  note: 'The stack, the heap, and pointers as wires. A move takes its wire along, a freed block fades, and a pointer that dangles is broken.',
  code: `<MemoryView
  label="Memory"
  frames={[
    {
      caption: 'The letters are on the heap.',
      stack: [{ name: 'main', vars: [{ name: 'a', to: 'text' }] }],
      heap: [{ id: 'text', fields: [{ name: 'bytes', value: 'tea' }] }],
    },
  ]}
/>`,
  Demo: MemoryViewDemo,
} satisfies Demo
