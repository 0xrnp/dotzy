import { useEffect, useLayoutEffect, useRef } from 'react'
import { useDotzy } from '../look/provider'
import { GAP, WaveBoard, type WaveLook } from './wave-board'

/** Hidden from assistive technology: the slider on it says the place in words. */
export function Wave({ peaks, share, state, color }: WaveLook) {
  const box = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const board = useRef<WaveBoard | null>(null)
  const { motion, revision } = useDotzy()
  const first = useRef({ motion, look: { peaks, share, state, color } })
  first.current = { motion, look: { peaks, share, state, color } }

  useLayoutEffect(() => {
    const element = box.current
    if (!element || !canvas.current) return
    const columns = () => Math.max(8, Math.floor(element.clientWidth / GAP))
    const { motion, look } = first.current
    const drawn = new WaveBoard(canvas.current, columns(), motion, look)
    board.current = drawn
    const size = new ResizeObserver(() => drawn.resize(columns()))
    size.observe(element)
    return () => {
      size.disconnect()
      drawn.destroy()
      board.current = null
    }
  }, [])
  useEffect(() => board.current?.setMotion(motion), [motion])
  useEffect(() => board.current?.refresh(revision), [revision])
  useEffect(() => board.current?.show({ peaks, share, state, color }), [peaks, share, state, color])

  return (
    <span ref={box} className="dz-audio-wave" aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}
