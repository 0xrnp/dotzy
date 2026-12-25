import { useEffect, useRef } from 'react'
import type { Tone } from '../engine/wire'
import { GameStage } from '../game-board/stage'
import { useDotwork } from '../look/provider'
import { type Frame, Player, useFrame } from '../player'
import { nextGeneration } from './life'

/** Cells along each side of the little board. */
const SIDE = 5
const GAP = 28
const MIDDLE = 12
const AROUND = [6, 7, 8, 11, 13, 16, 17, 18]

export interface RuleFrame extends Frame {
  cells: Uint8Array
  /** The rule is about the middle cell. */
  middle: boolean
}

const cellsAt = (...at: number[]) => {
  const cells = new Uint8Array(SIDE * SIDE)
  for (const one of at) cells[one] = 1
  return cells
}
const after = (cells: Uint8Array) => nextGeneration(cells, SIDE, SIDE, false)

/** Every picture after a step is worked out by the rules themselves, so it cannot say otherwise. */
export function ruleFrames(captions: readonly string[]): RuleFrame[] {
  const lonely = cellsAt(MIDDLE, 6)
  const row = cellsAt(11, MIDDLE, 13)
  const crowd = cellsAt(MIDDLE, 6, 8, 16, 18)
  // A glider in the top left, which has room to move one place down and across.
  const walk: Uint8Array[] = [cellsAt(1, 7, 10, 11, 12)]
  for (let i = 0; i < 4; i++) walk.push(after(walk[i] ?? cellsAt()))
  const pictures: [cells: Uint8Array, middle: boolean][] = [
    [cellsAt(MIDDLE), true],
    [lonely, true],
    [after(lonely), true],
    [row, true],
    [after(row), true],
    [crowd, true],
    [after(crowd), true],
    ...walk.map((cells): [Uint8Array, boolean] => [cells, false]),
  ]
  return pictures.map(([cells, middle], i) => ({
    cells,
    middle,
    // The last words stay for the rest of the walk.
    caption: captions[Math.min(i, captions.length - 1)] ?? '',
  }))
}

function Cells({ frames, color }: { frames: readonly RuleFrame[]; color: Tone }) {
  const { frame } = useFrame(frames)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<GameStage | null>(null)
  const { motion, revision } = useDotwork()
  const first = useRef(motion)

  useEffect(() => {
    if (!canvas.current) return
    const options = { columns: SIDE, rows: SIDE, gap: GAP, motion: first.current }
    stage.current = new GameStage(canvas.current, options, () => false)
    return () => {
      stage.current?.destroy()
      stage.current = null
    }
  }, [])
  useEffect(() => stage.current?.update({ columns: SIDE, rows: SIDE, gap: GAP, motion }), [motion])
  useEffect(() => stage.current?.refresh(revision), [revision])
  useEffect(() => {
    const board = stage.current
    if (!board || !frame) return
    board.setColor(color)
    board.clear()
    frame.cells.forEach((alive, at) => {
      const around = frame.middle && AROUND.includes(at)
      const [column, row] = [at % SIDE, Math.floor(at / SIDE)]
      // The neighbours that count are green, and the empty places around stand out a little.
      if (alive) board.dot(column, row, { size: 0.9, ...(around ? { color: 'good' } : {}) })
      else if (around) board.dot(column, row, { color: 'ink', size: 0.4, strength: 0.45 })
    })
    board.show(0.25)
  }, [frame, color])

  return (
    <span className="dw-life-cells" aria-hidden="true">
      <canvas ref={canvas} />
      {frame?.middle ? <span className="dw-life-middle" /> : null}
    </span>
  )
}

export function LifeRules({
  frames,
  label,
  color,
}: {
  frames: readonly RuleFrame[]
  label: string
  color: Tone
}) {
  return (
    <Player className="dw-life-rules" frames={frames} label={label}>
      <Cells frames={frames} color={color} />
    </Player>
  )
}
