import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { Signal } from '../engine/signal'

export interface CommentReply {
  id: string
  author: string
  /** The picture of the author. Without one there are the initials. */
  avatar?: string | undefined
  /** A `Date`, milliseconds, or text such as `2026-11-02` for a whole day. */
  date?: Date | number | string | undefined
  /** Plain text keeps its lines. Anything else is drawn as it is, such as an `InlineEdit`. */
  text: ReactNode
  /** Says that it was changed later. */
  edited?: boolean | undefined
  /** `busy` while it is being sent, `failed` when it was not. Nothing once it is there. */
  signal?: Signal | undefined
}

export interface ThreadComment extends CommentReply {
  /** Oldest first. A reply has no replies of its own. */
  replies?: readonly CommentReply[] | undefined
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/

/** When it was written, or nothing for a date that is none. */
export function readDate(date: CommentReply['date']) {
  if (date === undefined || date === null) return null
  const day = typeof date === 'string' ? DAY.exec(date) : null
  // `new Date('2026-11-02')` is midnight in London, which is still the day before in New York.
  const at = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(date)
  if (Number.isNaN(at.getTime())) return null
  return { at, wholeDay: day !== null, machine: day ? day[0] : at.toISOString() }
}

export const allOf = (comments: readonly ThreadComment[]): CommentReply[] =>
  comments.flatMap((comment) => [comment, ...(comment.replies ?? [])])

export interface News {
  /** So that the same words are read again. */
  times: number
  arrived: readonly CommentReply[]
  failed: boolean
}

/** What has come since the first look. What was loaded later from before that is no news. */
export function useNews(comments: readonly ThreadComment[], loading: boolean): News {
  const known = useRef<Map<string, Signal | undefined> | null>(null)
  const oldest = useRef(Number.POSITIVE_INFINITY)
  const [news, setNews] = useState<News>({ times: 0, arrived: [], failed: false })
  useEffect(() => {
    const before = known.current
    if (!before && loading) return
    const all = allOf(comments)
    // One that is being sent is not known yet, and so is read out once it is there.
    known.current = new Map([
      ...(before ?? []),
      ...all
        .filter(({ signal }) => signal !== 'busy')
        .map(({ id, signal }) => [id, signal] as const),
    ])
    const first = oldest.current
    const timeOf = ({ date }: CommentReply) => readDate(date)?.at.getTime() ?? first
    for (const comment of all) oldest.current = Math.min(oldest.current, timeOf(comment))
    if (!before) return
    const arrived = all.filter(
      (one) => !one.signal && !before.has(one.id) && (before.size === 0 || timeOf(one) >= first),
    )
    const failed = all.some(({ id, signal }) => signal === 'failed' && before.get(id) !== 'failed')
    if (arrived.length > 0 || failed)
      setNews(({ times }) => ({ times: times + 1, arrived, failed }))
  }, [comments, loading])
  return news
}
