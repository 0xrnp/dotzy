import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { GameBoard, type GameCell, type GameKey, type GameScreen } from '.'

const SIDE = 13
const WANTED = 15

const WAYS: Partial<Record<GameKey, readonly [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}
/** Where the sparks appear, one after another. */
const SPARKS: readonly GameCell[] = [
  [9, 3],
  [2, 10],
  [11, 11],
  [3, 2],
  [6, 8],
  [11, 1],
  [1, 6],
  [8, 12],
].map(([column = 0, row = 0]) => ({ column, row }))

const begin = () => ({
  you: { column: 6, row: 6 },
  hunter: { column: 0, row: 0 },
  way: [0, 0] as readonly [number, number],
  score: 0,
  steps: 0,
})

const same = (a: GameCell, b: GameCell) => a.column === b.column && a.row === b.row
const inside = (n: number) => Math.min(SIDE - 1, Math.max(0, n))
const where = (from: GameCell, to: GameCell) => {
  const [x, y] = [to.column - from.column, to.row - from.row]
  const parts = [
    x ? `${Math.abs(x)} ${x > 0 ? 'right' : 'left'}` : '',
    y ? `${Math.abs(y)} ${y > 0 ? 'down' : 'up'}` : '',
  ]
  return parts.filter(Boolean).join(' and ') || 'where you are'
}

function Chase() {
  const game = useRef(begin())
  const [score, setScore] = useState(0)
  const [over, setOver] = useState<'no' | 'lost' | 'won'>('no')
  const spark = () => SPARKS[game.current.score % SPARKS.length] ?? { column: 0, row: 0 }

  const draw = (board: GameScreen) => {
    const { you, hunter } = game.current
    board.clear()
    board.dot(spark().column, spark().row, { color: 'good', size: 0.7 })
    board.dot(you.column, you.row, { size: 1 })
    // Over you, so that one can see where it got you.
    board.dot(hunter.column, hunter.row, { color: 'hot', size: 1 })
  }

  return (
    <GameBoard
      label="Spark chase"
      columns={SIDE}
      rows={SIDE}
      rate={6}
      score={score}
      over={over !== 'no'}
      won={over === 'won'}
      describe={() => {
        const { you, hunter } = game.current
        return `The spark is ${where(you, spark())}. The hunter is ${where(you, hunter)}.`
      }}
      onDraw={draw}
      onRestart={() => {
        game.current = begin()
        setScore(0)
        setOver('no')
      }}
      onStep={(board, { keys }) => {
        const now = game.current
        const key = keys.pressed.at(-1)
        now.way = (key && WAYS[key]) ?? now.way
        now.you = {
          column: inside(now.you.column + now.way[0]),
          row: inside(now.you.row + now.way[1]),
        }
        now.steps++
        if (same(now.you, spark())) {
          setScore(++now.score)
          board.ripple(now.you.column, now.you.row)
        }
        // Slower than you, and only along one side at a time.
        if (now.steps % 2 === 0) {
          const x = now.you.column - now.hunter.column
          const y = now.you.row - now.hunter.row
          now.hunter =
            Math.abs(x) > Math.abs(y)
              ? { column: now.hunter.column + Math.sign(x), row: now.hunter.row }
              : { column: now.hunter.column, row: now.hunter.row + Math.sign(y) }
        }
        draw(board)
        const end = now.score >= WANTED ? 'won' : same(now.you, now.hunter) ? 'lost' : null
        if (!end) return true
        board.ripple(now.you.column, now.you.row)
        setOver(end)
        return false
      }}
    />
  )
}

export default {
  title: 'GameBoard',
  order: 150,
  note: 'The frame for a small game: a board of dots, a step, a score, keys, swipes and large buttons. Take the sparks, and keep away from the hunter.',
  code: `<GameBoard
  rate={6}
  score={score}
  over={over}
  onDraw={draw}
  onStep={(board, { keys }) => {
    move(keys.pressed)
    draw(board)
    return !caught()
  }}
  onRestart={reset}
/>`,
  Demo: Chase,
} satisfies Demo
