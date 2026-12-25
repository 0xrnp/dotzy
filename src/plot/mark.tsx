import type { CSSProperties } from 'react'
import { colorOf, markOf } from '../chart/marks'
import type { ChartSeries } from '../chart/model'
import { cssColor } from '../engine/palette'
import './plot.css'

type Look = Pick<ChartSeries, 'color' | 'signal'>

/** The attributes and the colour of what stands for one of several. */
export function lookOf(index: number, one: Look = {}) {
  const tone =
    colorOf(index, { key: '', label: '', ...one }) ?? `var(--dz-series-${markOf(index) + 1})`
  return {
    'data-signal': one.signal,
    style: { '--dz-plot-tone': cssColor(tone) } as CSSProperties,
  }
}

/** An area filled with the dots and the colour of its place in the list. */
export function PlotMark({
  index,
  series,
  look = markOf(index),
  className,
}: {
  index: number
  series?: Look | undefined
  /** Other dots than those of its place. */
  look?: number | undefined
  className?: string | undefined
}) {
  return (
    <span
      className={className ? `dz-plot-mark ${className}` : 'dz-plot-mark'}
      data-look={look}
      {...lookOf(index, series)}
    />
  )
}
