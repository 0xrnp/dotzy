import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button, type ButtonTask } from '../button'
import { type GitCommit, GitGraph } from '.'

interface Change extends GitCommit {
  changed: string
}

const history: readonly Change[] = [
  {
    id: 'e71b3d2c',
    parents: ['5c02a9fe'],
    message: 'Say how long a delivery takes',
    author: 'Ida Holm',
    date: '2026-11-19T15:20:00Z',
    refs: ['main'],
    changed: 'delivery/estimate.ts and 2 more files',
  },
  {
    id: 'a90f4c17',
    parents: ['38d6e0b2'],
    message: 'Send the basket when the network is back',
    author: 'Noor Vance',
    date: '2026-11-19T11:05:00Z',
    refs: ['offline-basket'],
    changed: 'basket/sync.ts and basket/sync.test.ts',
  },
  {
    id: '5c02a9fe',
    parents: ['c4471d08', '7be95f36'],
    message: "Merge branch 'search-filters'",
    author: 'Ida Holm',
    date: '2026-11-18T16:42:00Z',
    changed: '9 files of search-filters',
  },
  {
    id: '7be95f36',
    parents: ['19f2c6ad'],
    message: 'Remember the filters when someone comes back from a product to the list of results',
    author: 'Teo Lindqvist',
    date: '2026-11-18T14:10:00Z',
    refs: ['search-filters'],
    changed: 'search/filters.ts and search/results.tsx',
  },
  {
    id: '38d6e0b2',
    parents: ['c4471d08'],
    message: 'Keep the basket on the phone',
    author: 'Noor Vance',
    date: '2026-11-18T09:31:00Z',
    changed: 'basket/store.ts',
  },
  {
    id: 'c4471d08',
    parents: ['d05b8e91'],
    message: 'Write prices in the language of the visitor',
    author: 'Ida Holm',
    date: '2026-11-17T13:55:00Z',
    refs: ['tag: v2.4'],
    changed: 'price/format.ts and 11 more files',
  },
  {
    id: '19f2c6ad',
    parents: ['d05b8e91'],
    message: 'Filter by size and colour',
    author: 'Teo Lindqvist',
    date: '2026-11-17T10:18:00Z',
    changed: 'search/filters.ts and 4 more files',
  },
  {
    id: 'd05b8e91',
    parents: ['62aa7f4b'],
    message: 'Show pictures sooner on a slow line',
    author: 'Noor Vance',
    date: '2026-11-16T17:02:00Z',
    changed: 'product/picture.tsx',
  },
]

/** The merge that the buttons make. */
const merge: Change = {
  id: 'f8c31e60',
  parents: ['e71b3d2c', 'a90f4c17'],
  message: "Merge branch 'offline-basket'",
  author: 'Ida Holm',
  date: '2026-11-19T16:08:00Z',
  refs: ['main'],
  signal: 'busy',
  changed: '3 files of offline-basket',
}
const merged = history.map(({ refs, ...commit }) =>
  refs?.includes('main') ? commit : { ...commit, refs },
)

const pause = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000))

function GitGraphDemo() {
  const [commits, setCommits] = useState(history)
  const [open, setOpen] = useState('a90f4c17')
  const [running, setRunning] = useState(false)
  const shown = commits.find(({ id }) => id === open)

  const start = (end: Partial<Change>) => async (task: ButtonTask) => {
    setRunning(true)
    setCommits([merge, ...merged])
    setOpen(merge.id)
    await pause(3.5)
    if (task.signal.aborted) return
    setCommits([{ ...merge, ...end }, ...merged])
    setRunning(false)
  }

  return (
    <div style={{ width: '100%', minWidth: 0, display: 'grid', gap: 24 }}>
      <GitGraph
        label="History of the shop"
        commits={commits}
        selected={open}
        onCommitPress={setOpen}
        labels={{
          signals: { busy: 'tests running', done: 'tests passed', failed: 'tests failed' },
        }}
      />
      {shown ? (
        <p style={{ margin: 0 }}>
          {shown.message}. Changed {shown.changed}.
        </p>
      ) : null}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 32px' }}>
        <Button run={start({ signal: 'done' })} disabled={running} doneLabel="merged">
          merge offline-basket
        </Button>
        <Button
          variant="quiet"
          run={start({ signal: 'failed', note: '2 of 246' })}
          disabled={running}
          doneLabel="stopped at the tests"
        >
          merge it with a broken test
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'GitGraph',
  order: 41.3,
  wide: true,
  note: 'The history of a repository, newest first. Give it what `git log` says and it finds the lanes of the branches. The way from the chosen commit is lit, and only a commit with work on it moves.',
  code: "<GitGraph label=\"history\" commits={[{ id: 'c3', parents: ['c2', 'b1'], message: 'Merge search', refs: ['main'] }, { id: 'b1', parents: ['c1'], message: 'Add search' }, { id: 'c2', parents: ['c1'], message: 'Fix prices' }, { id: 'c1', parents: [], message: 'Begin' }]} />",
  Demo: GitGraphDemo,
} satisfies Demo
