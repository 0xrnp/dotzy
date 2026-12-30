---

title: Step by step explanations
description: Player and the views that draw arrays, trees, graphs, calls and states.
order: 9
---

# Step by step explanations

An explanation is a list of frames. Every frame says how things are in that step,
not what changed, and has a `caption` of one or two sentences. `Player` plays
them, and a view inside it draws the frame of the current step.

```tsx
import { type ArrayFrame, ArrayView, Player } from '@0xrnp/dotzy'

const frames: ArrayFrame[] = [
  { caption: 'Look in the middle.', values: [2, 5, 9, 12], pointers: { lo: 0, mid: 1, hi: 3 } },
  {
    caption: '9 is larger than 5, so go right.',
    values: [2, 5, 9, 12],
    pointers: { lo: 2, mid: 2, hi: 3 },
    marks: { done: [2] },
  },
]

export function Search() {
  return (
    <Player frames={frames} label="binary search for 9">
      <ArrayView frames={frames} label="the sorted numbers" />
    </Player>
  )
}
```

The frames are plain data, so a function can make them from a run of your
algorithm.

## The views

| To show                           | View             |
| --------------------------------- | ---------------- |
| array, stack or queue             | `ArrayView`      |
| search tree, heap, trie           | `TreeView`       |
| graph searches and shortest paths | `GraphView`      |
| a matrix or a maze                | `GridView`       |
| linked list                       | `LinkedListView` |
| who says what to whom             | `Sequence`       |
| states and events                 | `StateMachine`   |
| logic gates                       | `CircuitView`    |
| producers, a queue and workers    | `QueueView`      |
| cache hits and misses             | `CacheView`      |
| hash table                        | `HashTableView`  |
| stack, heap and pointers          | `MemoryView`     |
| call stack, tasks and microtasks  | `EventLoopView`  |

`Sequence` is the one view whose frames build on each other: give only what a
step adds.

```tsx
import { Player, Sequence, type SequenceFrame } from '@0xrnp/dotzy'

const frames: SequenceFrame[] = [
  {
    caption: 'The app asks for the cart.',
    events: [{ kind: 'message', from: 'app', to: 'server', text: 'GET /cart' }],
  },
  {
    caption: 'The answer is lost.',
    events: [{ kind: 'message', from: 'server', to: 'app', text: '200', reply: true, lost: true }],
  },
]

export function LostAnswer() {
  return (
    <Player frames={frames} label="a lost answer">
      <Sequence actors={[{ id: 'app' }, { id: 'server' }]} frames={frames} label="app and server" />
    </Player>
  )
}
```

To explain code line by line, use `StepThrough`. To drive a picture of your own,
give `Player` a function: `{(step) => <YourPicture step={step} />}`.
