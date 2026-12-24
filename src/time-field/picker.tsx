import { type KeyboardEvent, useId, useRef } from 'react'
import type { Clock } from './clock'
import { inRange, type Limits, nearest, offered } from './times'

const COLUMNS = 6
const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

interface Cell {
  /** Minutes since midnight. */
  at: number
  text: string
  /** What a screen reader says. */
  said: string
  allowed: boolean
  chosen: boolean
}

interface CellsProps {
  label: string
  cells: readonly Cell[]
  /** Written in front of a row, such as AM and PM. */
  heads?: readonly (string | undefined)[]
  onPick: (at: number) => void
}

/** Numbers in rows, one of them chosen. What is not allowed is a dot, so the rest stands out. */
function Cells({ label, cells, heads = [], onPick }: CellsProps) {
  const group = useRef<HTMLDivElement>(null)
  const name = useId()

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const ahead = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1
    const steps: Record<string, number> = {
      ArrowRight: ahead,
      ArrowLeft: -ahead,
      ArrowDown: COLUMNS,
      ArrowUp: -COLUMNS,
    }
    const step = steps[event.key]
    if (!step) return
    // The browser would go to the next number for down as well, and not to the row below.
    event.preventDefault()
    const from = cells.findIndex(
      ({ at }) => String(at) === (event.target as HTMLInputElement).value,
    )
    for (let i = from + step; cells[i]; i += step) {
      const cell = cells[i]
      if (!cell?.allowed) continue
      group.current?.querySelector<HTMLElement>(`[value="${cell.at}"]`)?.focus()
      onPick(cell.at)
      return
    }
  }

  return (
    <div
      ref={group}
      role="radiogroup"
      aria-label={label}
      className="dw-time-cells"
      onKeyDown={onKeyDown}
    >
      {cells.map(({ at, text, said, allowed, chosen }, i) => (
        <label
          key={at}
          className="dw-time-cell"
          data-head={i % COLUMNS === 0 ? heads[i / COLUMNS] : undefined}
        >
          <input
            type="radio"
            name={name}
            value={at}
            aria-label={said}
            checked={chosen}
            disabled={!allowed}
            onChange={() => onPick(at)}
          />
          {allowed ? text : null}
        </label>
      ))}
    </div>
  )
}

export interface PickerProps extends Limits {
  /** Minutes since midnight, when a time is chosen. */
  at: number | undefined
  onPick: (at: number) => void
  clock: Clock
  hourLabel: string
  minuteLabel: string
}

/** The whole day at once: one press for the hour, one for the minute. */
export function Picker({ at, onPick, clock, hourLabel, minuteLabel, ...limits }: PickerProps) {
  const hour = at === undefined ? undefined : Math.floor(at / 60)
  const first = HOURS.find((one) => nearest(one, 0, limits) !== undefined) ?? 0
  const halves = HOURS.filter((one) => one % COLUMNS === 0).map((one) => clock.half(one * 60))
  return (
    <>
      <Cells
        label={hourLabel}
        heads={halves.map((half, i) => (half === halves[i - 1] ? undefined : half))}
        cells={HOURS.map((one) => ({
          at: one * 60,
          text: clock.hour(one * 60),
          said: clock.wholeHour(one * 60),
          allowed: nearest(one, 0, limits) !== undefined,
          chosen: one === hour,
        }))}
        onPick={(picked) => {
          const next = nearest(picked / 60, at === undefined ? 0 : at % 60, limits)
          if (next !== undefined) onPick(next)
        }}
      />
      <Cells
        label={minuteLabel}
        cells={offered(hour ?? first, limits).map((one) => ({
          at: one,
          text: clock.minute(one),
          said: clock.time(one),
          // An hour comes first. Until then there is nothing for a minute to belong to.
          allowed: at !== undefined && inRange(one, limits),
          chosen: one === at,
        }))}
        onPick={onPick}
      />
    </>
  )
}
