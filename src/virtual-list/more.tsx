import { type Ref, useEffect, useRef, useState } from 'react'
import { Button } from '../button'
import { Passing } from '../scroll-area/follow'
import { Wire } from '../wire'
import type { Heights } from './heights'

/** An end that was reached, and what came of it. */
interface End {
  count: number
  first: string | undefined
  last: string | undefined
}

interface MoreOptions<Item> {
  load: (() => unknown) | undefined
  rows: Heights<Item>
  /** The rows are a part of the list only, or stay at the end by themselves. */
  waits: boolean
  /** Whether the last row is in view, or close to it. */
  nearEnd: () => boolean
}

/** Asks for more rows when the end comes near, and keeps what became of it. */
export function useMore<Item>({ load, rows, waits, nearEnd }: MoreOptions<Item>) {
  /** The end that was asked for last. What comes back for another one is too late. */
  const asked = useRef<End | null>(null)
  const [state, setState] = useState<{ end: End; is: 'busy' | 'failed' } | null>(null)

  // With neither its first nor its last row it is another list, which has an end of its own.
  const isOther = ({ count, first = '', last = '' }: End) =>
    !waits && count > 0 && rows.indexOf(first) < 0 && rows.indexOf(last) < 0
  const now =
    state && !isOther(state.end) && (state.is === 'busy' || state.end.count === rows.count)
      ? state.is
      : null

  const ask = () => {
    const end = { count: rows.count, first: rows.keys[0], last: rows.keys.at(-1) }
    asked.current = end
    const answer = load?.()
    if (!(answer instanceof Object && 'then' in answer)) {
      setState(null)
      return
    }
    const settle = (is: 'failed' | null) => {
      if (asked.current === end) setState(is && { end, is })
    }
    setState({ end, is: 'busy' })
    Promise.resolve(answer).then(
      () => settle(null),
      () => settle('failed'),
    )
  }

  // Every scroll that brings other rows, and every new height, draws the list again.
  useEffect(() => {
    if (!load || waits || now === 'busy' || !nearEnd()) return
    const end = asked.current
    if (!end || end.count !== rows.count || isOther(end)) ask()
  })

  return { now, ask }
}

const BUSY = { strands: 1, taper: false, every: 60 } as const
const BROKEN = { taper: false, sag: 5, gap: 7 } as const

interface MoreProps {
  now: 'busy' | 'failed' | null
  words: { busy: string; failed: string; retry: string }
  onRetry: () => void
  /** The rows were moved so far without a scroll, and this goes with them. */
  shift: number
  ref: Ref<HTMLDivElement>
}

/** Stands below the last row. */
export function More({ now, words, onRetry, shift, ref }: MoreProps) {
  return (
    <div
      ref={ref}
      className="dz-virtual-more"
      data-now={now ?? undefined}
      style={shift === 0 ? undefined : { translate: `0 ${shift}px` }}
    >
      {now ? (
        <Wire
          className="dz-virtual-more-wire"
          signal={now}
          options={now === 'busy' ? BUSY : BROKEN}
        />
      ) : null}
      <span role="status">{now ? words[now] : null}</span>
      {now === 'failed' ? (
        <Passing>
          <Button variant="quiet" size="small" onClick={onRetry}>
            {words.retry}
          </Button>
        </Passing>
      ) : null}
    </div>
  )
}
