import { type CSSProperties, memo } from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { Dots } from '../look/dots'
import { Icon } from '../look/icon'

export interface RowProps {
  id: string
  /** Of the task or the group. */
  rowKey: string
  index: number
  kind: 'task' | 'group'
  level: number
  open: boolean | undefined
  label: string
  /** Beside the name. */
  word: string | undefined
  tone: 'strain' | 'hot' | undefined
  start: string
  end: string
  state: string
  /** Where its bar is, in pixels from the start of the time. */
  left: number | undefined
  width: number
  milestone: boolean
  done: boolean
  critical: boolean
  color: Tone | undefined
  active: boolean
  held: boolean
  busy: boolean
  editable: boolean
  /** The dates it would have, while it is held. */
  tag: string | undefined
}

export const GanttRow = memo(function GanttRow(row: RowProps) {
  const { index, open, left, milestone, color } = row
  return (
    <tr
      id={row.id}
      className="dz-gantt-row"
      data-row={row.rowKey}
      data-kind={row.kind}
      data-critical={row.critical || undefined}
      data-active={row.active || undefined}
      data-held={row.held || undefined}
      tabIndex={-1}
      aria-level={row.level}
      aria-rowindex={index + 2}
      aria-expanded={open}
      aria-busy={row.busy || undefined}
      style={{ '--dz-gantt-at': index } as CSSProperties}
    >
      <th scope="row" className="dz-gantt-name">
        {open === undefined ? null : (
          <span className="dz-gantt-toggle" data-open={open} aria-hidden="true">
            <Icon name="right" />
          </span>
        )}
        <span className="dz-gantt-label" title={row.label}>
          {row.label}
        </span>
        {row.word ? (
          <span className="dz-gantt-word" data-tone={row.tone} aria-hidden="true">
            {row.word}
          </span>
        ) : null}
      </th>
      <td className="dz-hidden" suppressHydrationWarning>
        {row.start}
      </td>
      <td className="dz-hidden" suppressHydrationWarning>
        {row.end}
      </td>
      <td className="dz-hidden" suppressHydrationWarning>
        {row.state}
      </td>
      {left === undefined || row.kind === 'group' ? null : (
        <td
          className={milestone ? 'dz-gantt-mark' : 'dz-gantt-bar'}
          data-bar={row.editable ? 'move' : ''}
          data-done={row.done || undefined}
          data-tone={row.tone}
          aria-hidden="true"
          style={
            {
              '--dz-gantt-left': `${left}px`,
              '--dz-gantt-width': `${row.width}px`,
              color: color && cssColor(color),
            } as CSSProperties
          }
        >
          {milestone ? (
            <span className="dz-gantt-diamond" data-checked={row.done || undefined}>
              <Dots />
            </span>
          ) : row.editable ? (
            <>
              <span className="dz-gantt-grip" data-part="start" />
              <span className="dz-gantt-grip" data-part="end" />
            </>
          ) : null}
          {row.tag ? <span className="dz-gantt-tag">{row.tag}</span> : null}
        </td>
      )}
    </tr>
  )
})
