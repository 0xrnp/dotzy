import { useLayoutEffect, useRef, useState } from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import { type Rgb, read, write } from './color'

export interface ColorSwatch {
  label: string
  /** One of the theme, such as `accent`, or any CSS colour. */
  color: Tone
}

interface SwatchesProps {
  label: string
  swatches: readonly ColorSwatch[]
  /** As hex. */
  current: string
  onPick: (color: Rgb) => void
}

const WIRE = { taper: false, swell: 0.4, sag: 2, gap: 4 } as const

/** Two names can have one colour in a theme. The first of them stays. */
export function Swatches({ label, swatches, current, onPick }: SwatchesProps) {
  const { revision } = useDotwork()
  const box = useRef<HTMLFieldSetElement>(null)
  const [colors, setColors] = useState<readonly (Rgb | null)[]>([])
  const wanted = JSON.stringify([revision, ...swatches.map(({ color }) => cssColor(color))])
  // Before it is seen, because a colour less moves the others.
  useLayoutEffect(() => {
    const place = box.current
    const [, ...all] = JSON.parse(wanted) as string[]
    if (place) setColors(all.map((color) => read(color, place)))
  }, [wanted])

  const hexes = colors.map((rgb) => rgb && write(rgb, 'hex'))
  if (swatches.length === 0) return null
  return (
    <fieldset ref={box} className="dw-color-swatches" aria-label={label}>
      {swatches.map(({ label: name, color }, i) => {
        const rgb = colors[i]
        const hex = hexes[i]
        if (hex && hexes.indexOf(hex) < i) return null
        const on = Boolean(hex) && hex === current
        return (
          <button
            key={`${name} ${color}`}
            type="button"
            className="dw-color-swatch"
            aria-label={name}
            aria-pressed={on}
            title={name}
            onClick={() => {
              if (rgb) onPick(rgb)
            }}
          >
            <span className="dw-color-chip" style={{ backgroundColor: cssColor(color) }} />
            <Wire className="dw-color-swatch-wire" signal={on ? 'lit' : 'idle'} options={WIRE} />
          </button>
        )
      })}
    </fieldset>
  )
}
