import { type RefObject, useLayoutEffect, useRef } from 'react'
import { useDotzy } from '../look/provider'
import { type Scene, SceneStage } from './scene'

/**
 * Puts a scene into a box for as long as the component is on the page. `show` tells the scene what
 * the page wants, after every render, and the scene itself finds out what is different.
 */
export function useScene<S extends Scene, B extends HTMLElement = HTMLDivElement>(
  make: () => S,
  show: (scene: S) => void,
  paused = false,
): {
  box: RefObject<B | null>
  canvas: RefObject<HTMLCanvasElement | null>
  /** `null` until the box is on the page. */
  held: RefObject<{ scene: S; stage: SceneStage } | null>
} {
  const box = useRef<B>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const held = useRef<{ scene: S; stage: SceneStage } | null>(null)
  const { motion, revision } = useDotzy()
  // What stands still by itself still answers a touch, as in calm motion.
  const now = paused && motion === 'lively' ? 'calm' : motion
  const latest = useRef({ make, show, now })
  latest.current = { make, show, now }

  useLayoutEffect(() => {
    if (!box.current || !canvas.current) return
    const { make, show, now } = latest.current
    const scene = make()
    show(scene)
    const stage = new SceneStage(box.current, canvas.current, scene, now)
    held.current = { scene, stage }
    return () => {
      stage.destroy()
      held.current = null
    }
  }, [])

  useLayoutEffect(() => held.current?.stage.setMotion(now), [now])
  useLayoutEffect(() => held.current?.stage.refresh(revision), [revision])
  useLayoutEffect(() => {
    if (!held.current) return
    latest.current.show(held.current.scene)
    held.current.stage.wake()
  })
  return { box, canvas, held }
}
