import { useState } from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import type { Scene } from './scene'

export interface StillDot {
  x: number
  y: number
  /** How wide it is. */
  size: number
  strength: number
  tone: Tone
}

export interface StillDots {
  key: string
  tone: Tone
  strength: number
  size: number
  path: string
}

/** Units for a pixel, so that whole numbers are fine enough. */
export const FINE = 2

/** Dots as paths, one path for all that look the same, for a page without scripts. */
export function pathsOf(dots: readonly StillDot[]): StillDots[] {
  const groups = new Map<string, StillDots & { x: number; y: number }>()
  for (const { x, y, size, strength, tone } of dots) {
    const wide = Math.max(1, Math.round(size * 2)) / 2
    const strong = Math.max(1, Math.round(strength * 5)) / 5
    const key = `${tone} ${strong} ${wide}`
    const group = groups.get(key) ?? {
      key,
      tone,
      strength: strong,
      size: wide * FINE,
      path: '',
      x: 0,
      y: 0,
    }
    const [px, py] = [Math.round(x * FINE), Math.round(y * FINE)]
    // Steps from one to the next are shorter than places.
    group.path += `m${px - group.x} ${py - group.y}h0`
    group.x = px
    group.y = py
    groups.set(key, group)
  }
  return [...groups.values()].map(({ key, tone, strength, size, path }) => ({
    key,
    tone,
    strength,
    size,
    path,
  }))
}

/** The first frame of a scene, in a room of this size. */
export function stillOf(scene: Scene, width: number, height: number): StillDots[] {
  const dots: StillDot[] = []
  scene.fit(width, height, true)
  scene.step(0, 'off')
  scene.draw({
    dot: (x, y, radius, strength, tone) => {
      if (strength < 0.06 || radius < 0.2 || x < 0 || y < 0 || x > width || y > height) return
      dots.push({
        x,
        y,
        size: radius * 2,
        strength: Math.min(1, strength),
        tone: scene.tones[tone] ?? 'ink',
      })
    },
  })
  return pathsOf(dots)
}

/**
 * What a page shows before scripts run: the first frame, larger or smaller to fill the box. The
 * canvas takes its place.
 */
export function StillPicture({
  make,
  width,
  height,
  fill = false,
}: {
  make: () => Scene
  width: number
  height: number
  /** Cuts off what does not fit, instead of leaving room beside it. */
  fill?: boolean | undefined
}) {
  // Once, because it is gone as soon as scripts run.
  const [paths] = useState(() => stillOf(make(), width, height))
  return (
    <svg
      viewBox={`0 0 ${width * FINE} ${height * FINE}`}
      preserveAspectRatio={fill ? 'xMidYMax slice' : undefined}
      aria-hidden="true"
    >
      {paths.map(({ key, tone, strength, size, path }) => (
        <path
          key={key}
          d={path}
          fill="none"
          strokeLinecap="round"
          strokeWidth={size}
          style={{ stroke: cssColor(tone), opacity: strength }}
        />
      ))}
    </svg>
  )
}
