import type { ComponentProps, ReactNode } from 'react'
import { SIGNAL_LABELS } from '../chart/marks'
import type { ChartSeries } from '../chart/model'
import type { Signal } from '../engine/signal'
import { PlotMark } from './mark'
import './plot.css'

export type SignalLabels = Partial<Record<Signal, string>>

/** The word for a state, when there is something to say. */
export const wordOf = (signal: Signal | undefined, labels?: SignalLabels) =>
  signal && signal !== 'idle' ? { ...SIGNAL_LABELS, ...labels }[signal] : undefined

/** The name of a series and what its signal says. */
export function SeriesName({
  series: { label, signal },
  labels,
}: {
  series: Pick<ChartSeries, 'label' | 'signal'>
  labels?: SignalLabels | undefined
}): ReactNode {
  const word = wordOf(signal, labels)
  return (
    <span className="dz-plot-name">
      {label}
      {word ? (
        <>
          <span className="dz-hidden">:</span>
          <span className="dz-plot-word" data-signal={signal}>
            {' '}
            {word}
          </span>
        </>
      ) : null}
    </span>
  )
}

/** Says what the areas in the picture stand for, one item each. */
export const Legend = ({ children }: { children: ReactNode }) => (
  <ul className="dz-plot-legend">{children}</ul>
)

/** An item of the legend: a piece of the area, and its name. */
export const LegendItem = ({
  children,
  ...mark
}: Omit<ComponentProps<typeof PlotMark>, 'className'> & { children: ReactNode }) => (
  <li>
    <PlotMark {...mark} className="dz-plot-swatch" />
    {children}
  </li>
)
