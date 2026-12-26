import { type ComponentPropsWithoutRef, type MouseEvent, useEffect, useState } from 'react'
import { linesIn, WordWatch } from '../dot-field/words'
import { within } from '../dot-morph/scene'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import type { Tone } from '../engine/wire'
import { followFinger } from '../look/finger'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Hush } from '../particles/words'
import { Sea, type SeaLook } from './sea'
import './dot-wave.css'

export interface DotWaveProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  /** How high the waves are: 0.4 is a quiet evening, 1 the usual, and 2 the most. */
  waves?: number | undefined
  /** With the moon, and its path of light on the water. */
  moon?: boolean | undefined
  /** With a small boat, which sails to where the water is pressed. */
  boat?: boolean | undefined
  /** How fast it moves: 2 is twice as fast, and 0 stands. It moves in `lively` motion only. */
  speed?: number | undefined
  /** Colour of the moon, its light and the sail, instead of gold. */
  color?: Tone | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

/**
 * The sea at night behind its children, in perspective: waves that hide what is behind them, the
 * path of the moon, and a boat. It answers the pointer, and steps back behind words.
 */
export function DotWave({
  waves = 1,
  moon = true,
  boat = true,
  speed = 1,
  color = 'var(--dz-wave-light)',
  pauseLabel = 'Stop the sea',
  playLabel = 'Let the sea move',
  className,
  children,
  onPointerMove,
  onPointerLeave,
  onPointerCancel,
  onClick,
  ...rest
}: DotWaveProps) {
  const { motion } = useDotzy()
  const live = useLive()
  const [paused, setPaused] = useState(false)
  const pace = within(speed, 0, 5, 1)
  const look: SeaLook = { waves: within(waves, 0, 2, 1), speed: pace, moon, boat, light: color }
  const { box, canvas, held } = useScene(
    () => new Sea(),
    (scene) => scene.show(look),
    paused,
  )

  useEffect(() => {
    const [around, drawing, { scene, stage } = {}] = [
      box.current,
      canvas.current,
      held.current ?? {},
    ]
    if (!around || !drawing || !scene) return
    const words = new WordWatch(around, drawing, () => {
      const hush = new Hush(linesIn(around), drawing.getBoundingClientRect())
      scene.loud = (x, y) => hush.at(x, y)
      stage?.wake()
    })
    words.now()
    return () => words.destroy()
  }, [box, canvas, held])

  const point = (at: { clientX: number; clientY: number } | null) => {
    const { scene, stage } = held.current ?? {}
    scene?.pointer.to(at && stage ? stage.inside(at.clientX, at.clientY) : null)
    stage?.wake()
  }
  // It answers a click with dots and does nothing more, so the keyboard has nothing to miss here.
  const byHand = {
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      onClick?.(event)
      // Not the keyboard on what is in it, and not the end of selecting words.
      if (event.detail === 0 || getSelection()?.isCollapsed === false) return
      const { target, clientX, clientY } = event
      // A press on a button in front is not a press on the water.
      if (target instanceof Element && target.closest('a, button, input, select, textarea, label'))
        return
      const { scene, stage } = held.current ?? {}
      if (!scene || !stage) return
      scene.press(stage.inside(clientX, clientY))
      stage.wake()
    },
  }
  return (
    <div
      {...rest}
      ref={box}
      className={className ? `dz-dot-wave ${className}` : 'dz-dot-wave'}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        // A finger is followed by its touch events.
        if (event.pointerType !== 'touch') point(event)
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        point(null)
      }}
      onPointerCancel={(event) => {
        onPointerCancel?.(event)
        point(null)
      }}
      {...followFinger(point, rest)}
      {...byHand}
    >
      <span className="dz-dot-wave-dots" aria-hidden="true">
        <canvas ref={canvas} />
        {live ? null : (
          <StillPicture
            make={() => {
              const scene = new Sea()
              scene.show(look)
              return scene
            }}
            width={640}
            height={360}
            fill
          />
        )}
      </span>
      {children}
      {live && motion === 'lively' && pace > 0 ? (
        <Turn
          paused={paused}
          label={paused ? playLabel : pauseLabel}
          onPress={() => setPaused(!paused)}
        />
      ) : null}
    </div>
  )
}
