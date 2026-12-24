import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Field } from '../field'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type GridArrow, type GridCell, type GridFrame, GridView } from '.'

interface Edit {
  cost: number
  from: GridCell
  /** What the edit does, for the caption. */
  text: string
}

/** Fewest single letter edits that turn one word into another: the Levenshtein distance. */
export function editFrames(from: string, to: string): GridFrame[] {
  const table: (number | null)[][] = Array.from({ length: from.length + 1 }, () =>
    Array.from({ length: to.length + 1 }, () => null),
  )
  const cameFrom = new Map<string, GridCell>()
  const frames: GridFrame[] = []
  const show = (caption: string, more: Partial<GridFrame> = {}) => {
    frames.push({ caption, values: table.map((row) => [...row]), ...more })
  }
  const word = (text: string) => (text ? `\`${text}\`` : 'nothing')
  const costAt = ([row, column]: GridCell) => table[row]?.[column] ?? 0
  const set = ([row, column]: GridCell, cost: number, source?: GridCell) => {
    const line = table[row]
    if (line) line[column] = cost
    if (source) cameFrom.set(`${row},${column}`, source)
  }

  show(
    `How many edits turn ${word(from)} into ${word(to)}? Each cell will hold the answer for the letters down to its row and up to its column.`,
  )
  set([0, 0], 0)
  for (let i = 1; i <= from.length; i++) set([i, 0], i, [i - 1, 0])
  for (let j = 1; j <= to.length; j++) set([0, j], j, [0, j - 1])
  show(
    'The first row starts with nothing, so it only adds letters. The first column ends with nothing, so it only removes them.',
    {
      marks: {
        active: [...from, '']
          .map((_, i): GridCell => [i, 0])
          .concat([...to].map((_, j): GridCell => [0, j + 1])),
      },
    },
  )

  for (let i = 1; i <= from.length; i++) {
    for (let j = 1; j <= to.length; j++) {
      const here: GridCell = [i, j]
      const old = from[i - 1] ?? ''
      const wanted = to[j - 1] ?? ''
      const diagonal: GridCell = [i - 1, j - 1]
      const above: GridCell = [i - 1, j]
      const before: GridCell = [i, j - 1]
      const goal = `${word(from.slice(0, i))} to ${word(to.slice(0, j))}`
      if (old === wanted) {
        set(here, costAt(diagonal), diagonal)
        show(
          `${goal}: both end in \`${old}\`, so take the ${costAt(diagonal)} from before it. No new edit.`,
          {
            marks: { active: [here], done: [diagonal] },
            arrows: [{ from: diagonal, to: here, mark: 'active' }],
          },
        )
        continue
      }
      const edits: Edit[] = [
        { cost: costAt(diagonal), from: diagonal, text: `replace \`${old}\` with \`${wanted}\`` },
        { cost: costAt(above), from: above, text: `remove \`${old}\`` },
        { cost: costAt(before), from: before, text: `add \`${wanted}\`` },
      ]
      const best = edits.reduce((a, b) => (b.cost < a.cost ? b : a))
      set(here, best.cost + 1, best.from)
      show(
        `${goal}: the smallest of the three cells before it is ${best.cost}. From there, ${best.text}: ${best.cost} + 1 = ${best.cost + 1}.`,
        {
          marks: { active: [here], done: edits.map((edit) => edit.from) },
          arrows: [{ from: best.from, to: here, mark: 'active' }],
        },
      )
    }
  }

  const path: GridCell[] = [[from.length, to.length]]
  const arrows: GridArrow[] = []
  const edits: string[] = []
  for (let here = path[0]; here; here = path[0]) {
    const source = cameFrom.get(`${here[0]},${here[1]}`)
    if (!source) break
    const [i, j] = here
    if (costAt(source) < costAt(here)) {
      const old = from[i - 1] ?? ''
      const wanted = to[j - 1] ?? ''
      if (source[0] === i) edits.unshift(`add \`${wanted}\``)
      else if (source[1] === j) edits.unshift(`remove \`${old}\``)
      else edits.unshift(`replace \`${old}\` with \`${wanted}\``)
    }
    arrows.unshift({ from: source, to: here, mark: 'active' })
    path.unshift(source)
  }
  const total = costAt([from.length, to.length])
  show(
    `The last cell has the answer: ${total}. The arrows that led there say how: ${edits.join(', ') || 'keep everything'}.`,
    { marks: { active: path }, arrows },
  )
  return frames
}

const tidy = (value: number) => Math.round(value * 100) / 100

/** Attention: every word compares its query with the key of every word. */
export function attentionFrames(
  words: readonly string[],
  queries: readonly (readonly number[])[],
  keys: readonly (readonly number[])[],
): GridFrame[] {
  const size = keys[0]?.length ?? 1
  const scores = queries.map((query) =>
    keys.map((key) => query.reduce((sum, q, i) => sum + q * (key[i] ?? 0), 0) / Math.sqrt(size)),
  )
  const weights = scores.map((row) => {
    const powers = row.map(Math.exp)
    const total = powers.reduce((a, b) => a + b, 0)
    return powers.map((power) => tidy(power / total))
  })
  const upTo = (count: number) => weights.map((row, i) => row.map((w) => (i < count ? w : null)))
  return [
    {
      caption: 'Each row is a word that looks around. Each column is a word that it can look at.',
      values: upTo(0),
    },
    ...words.map((word, i): GridFrame => {
      const row = weights[i] ?? []
      const most = row.indexOf(Math.max(...row))
      return {
        caption: `\`${word}\` compares its query with every key. Softmax turns the scores into shares of 1, and \`${words[most]}\` gets the most: ${row[most]}.`,
        values: upTo(i + 1),
        marks: { active: [[i, most]] },
      }
    }),
  ]
}

/** Floods a maze from the start. `#` is a wall. Every number is the distance in steps. */
export function floodFrames(maze: readonly string[], start: GridCell, goal: GridCell): GridFrame[] {
  const values: (string | number | null)[][] = maze.map((row) => [...row].map(() => null))
  const cameFrom = new Map<string, GridCell>()
  const free = ([row, column]: GridCell) =>
    (maze[row]?.[column] ?? '#') !== '#' && values[row]?.[column] === null
  const write = ([row, column]: GridCell, value: number) => {
    const line = values[row]
    if (line) line[column] = value
  }
  const frames: GridFrame[] = []
  const show = (caption: string, more: Partial<GridFrame>) => {
    frames.push({ caption, values: values.map((row) => [...row]), ...more })
  }

  write(start, 0)
  show('Start here, 0 steps away.', { marks: { active: [start] } })
  let edge = [start]
  for (let far = 1; edge.length > 0; far++) {
    const next: GridCell[] = []
    for (const [row, column] of edge) {
      const around: GridCell[] = [
        [row - 1, column],
        [row, column + 1],
        [row + 1, column],
        [row, column - 1],
      ]
      for (const cell of around) {
        if (!free(cell)) continue
        write(cell, far)
        cameFrom.set(String(cell), [row, column])
        next.push(cell)
      }
    }
    if (next.length > 0)
      show(`Every free cell beside those is ${far} ${far > 1 ? 'steps' : 'step'} away.`, {
        marks: { active: next },
      })
    if (next.some((cell) => String(cell) === String(goal))) {
      const path = [goal]
      for (let from = cameFrom.get(String(goal)); from; from = cameFrom.get(String(from)))
        path.unshift(from)
      show(`The way out is ${far} steps long. Walk back along falling numbers to find it.`, {
        marks: { active: path },
      })
      return frames
    }
    edge = next
  }
  show('Nothing is left to flood, so there is no way out.', { marks: { wrong: [goal] } })
  return frames
}

const words = ['the', 'cat', 'sat', 'down']
// Made up by hand. A real model learns them, and has hundreds of numbers for each word.
const queries = [
  [0.4, 2.1],
  [1.9, 0.3],
  [2.4, 1.2],
  [0.2, 2.6],
]
const keys = [
  [0.3, 0.2],
  [2.2, 0.4],
  [0.6, 2.3],
  [0.4, 1.1],
]
const maze = ['..#....', '.#..##.', '....#..', '.##.#.#', '...#...']
const walls = maze.flatMap((row, r) =>
  [...row].flatMap((cell, c): GridCell[] => (cell === '#' ? [[r, c]] : [])),
)

const attention = attentionFrames(words, queries, keys)
const flood = floodFrames(maze, [0, 0], [4, 6])
const topics = ['edit distance', 'attention', 'maze'] as const

function GridViewDemo() {
  const [topic, setTopic] = useState<(typeof topics)[number]>('edit distance')
  const [from, setFrom] = useState('horse')
  const [to, setTo] = useState('ros')
  const edits = editFrames(from, to)
  return (
    <div style={{ display: 'grid', gap: 24, width: '100%', alignSelf: 'start' }}>
      <SegmentedControl
        label="grid"
        options={topics.map((value) => ({ value, label: value }))}
        value={topic}
        onValueChange={setTopic}
      />
      {topic === 'edit distance' ? (
        <>
          <div style={{ display: 'grid', gap: 24, gridTemplateColumns: '1fr 1fr' }}>
            <Field label="from" value={from} maxLength={6} onValueChange={setFrom} />
            <Field label="to" value={to} maxLength={6} onValueChange={setTo} />
          </div>
          <Player key={`${from} ${to}`} frames={edits} label="Edit distance">
            <GridView
              label={`Edits from ${from} to ${to}`}
              frames={edits}
              rowHeaders={['', ...from]}
              columnHeaders={['', ...to]}
              markLabels={{ done: 'looked at' }}
            />
          </Player>
        </>
      ) : topic === 'attention' ? (
        <Player frames={attention} label="Attention">
          <GridView
            label="Attention between four words"
            frames={attention}
            rowHeaders={words}
            columnHeaders={words}
            heat={[0, 1]}
          />
        </Player>
      ) : (
        <Player frames={flood} label="Maze">
          <GridView label="Steps from the start of a maze" frames={flood} walls={walls} />
        </Player>
      )}
    </div>
  )
}

export default {
  title: 'GridView',
  order: 114,
  note: 'A matrix for dynamic programming, attention maps and mazes. Arrows say where a value came from.',
  code: '<GridView label="Edits" frames={frames} rowHeaders={rows} columnHeaders={columns} />',
  Demo: GridViewDemo,
} satisfies Demo
