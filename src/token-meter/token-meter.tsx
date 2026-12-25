import { Meter } from '@base-ui/react/meter'
import {
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { shortTokens } from '../model-picker/tokens'
import { readable, visibleIn } from '../thinking/visible'
import { Wire } from '../wire'
import './token-meter.css'

export interface TokenPart {
  id: string
  label: string
  tokens: number
  /** A few words more, such as `12 files`. */
  note?: string | undefined
  /** One of the theme or any CSS colour. Each part has its own when left out. */
  color?: Tone | undefined
}

export interface TokenMeterLabels {
  used: (used: string, limit: string, percent: string) => string
  /** Without a limit. */
  total: (used: string) => string
  near: string
  over: (tokens: string) => string
  /** Beside the part that uses the most. */
  most: string
  mostIs: (label: string) => string
  /** The room that is left. */
  free: string
}

const LABELS: TokenMeterLabels = {
  used: (used, limit, percent) => `${used} of ${limit}, ${percent}`,
  total: (used) => `${used} tokens`,
  near: 'Nearly full',
  over: (tokens) => `${tokens} over the limit`,
  most: 'uses most',
  mostIs: (label) => `${label} uses the most`,
  free: 'Free',
}

export interface TokenMeterProps
  extends Omit<
    ComponentProps<typeof Meter.Root>,
    'className' | 'children' | 'value' | 'min' | 'max' | 'format' | 'getAriaValueText' | 'locale'
  > {
  className?: string | undefined
  label?: ReactNode
  /** What is in the context, such as the system prompt, files, the chat and the answer. */
  parts: readonly TokenPart[]
  /** How many tokens the model can keep in mind. */
  limit: number
  /** The share from 0 to 1 from which on it warns. */
  warnAt?: number | undefined
  /** More is on its way, such as an answer that streams in. */
  busy?: boolean | undefined
  locale?: string | undefined
  labels?: Partial<TokenMeterLabels> | undefined
}

type Level = 'fine' | 'near' | 'over'
/** Drawings of dots in the stylesheet, so that parts can be told apart without their colours. */
const PATTERNS = 5
const WIRE = { taper: false, swell: 0.4, sag: 0, every: 50, still: true } as const

const count = (tokens: unknown) =>
  typeof tokens === 'number' && Number.isFinite(tokens) && tokens > 0 ? tokens : 0

/** Numbers that can be added up, a key for each part, and the largest one. */
function read(parts: readonly TokenPart[]) {
  const seen = new Map<string, number>()
  let total = 0
  let most: { key: string; label: string; tokens: number } | undefined
  const rows = parts.map((part, i) => {
    const again = seen.get(part.id) ?? 0
    seen.set(part.id, again + 1)
    const key = again === 0 ? part.id : `${part.id} ${again}`
    const tokens = count(part.tokens)
    total += tokens
    const label = readable(part.label)
    if (tokens > (most?.tokens ?? 0)) most = { key, label, tokens }
    const color = part.color ? cssColor(part.color) : `var(--dz-series-${(i % PATTERNS) + 1})`
    const note = part.note && readable(part.note)
    return { ...part, label, note, key, tokens, pattern: (i % PATTERNS) + 1, color }
  })
  return { rows, total, most }
}

/** How full the context of a model is, and with what. */
export function TokenMeter({
  className,
  label = 'Context',
  parts,
  limit,
  warnAt = 0.8,
  busy = false,
  locale,
  labels,
  ...rest
}: TokenMeterProps) {
  const words = { ...LABELS, ...labels }
  const lang = useLocale(locale)
  const { rows, total, most } = read(parts)
  const room = count(limit)
  const free = Math.max(0, room - total)
  const level: Level =
    room === 0 ? 'fine' : total > room ? 'over' : total >= room * warnAt ? 'near' : 'fine'

  const share = (tokens: number) => tokens / Math.max(1, room || total)
  const percent = (tokens: number) => {
    const exact = share(tokens)
    // Some is not nothing, and 99.7% is not yet all of it.
    const shown = exact < 1 ? Math.min(0.99, exact) : exact
    if (exact > 0 && exact < 0.01) return `<${(0.01).toLocaleString(lang, { style: 'percent' })}`
    return shown.toLocaleString(lang, { style: 'percent', maximumFractionDigits: 0 })
  }
  const short = (tokens: number) => shortTokens(tokens, lang)

  const warning =
    level === 'over' ? words.over(short(total - room)) : level === 'near' ? words.near : undefined
  const reading =
    room === 0 ? words.total(short(total)) : words.used(short(total), short(room), percent(total))
  const news = useNews(level, warning)

  return (
    <>
      <Meter.Root
        {...rest}
        className={className ? `dz-tokens ${className}` : 'dz-tokens'}
        data-level={level}
        aria-busy={busy || undefined}
        value={Math.min(total, room || total)}
        max={room || Math.max(1, total)}
        getAriaValueText={() =>
          [warning, reading, most && words.mostIs(most.label)].filter(Boolean).join('. ')
        }
      >
        <div className="dz-tokens-head">
          <Meter.Label className="dz-tokens-label">{visibleIn(label, readable)}</Meter.Label>
          <span className="dz-tokens-reading">{reading}</span>
        </div>
        <Meter.Track className="dz-tokens-track">
          {rows.map(({ key, tokens, pattern, color }) =>
            tokens === 0 ? null : (
              <span
                key={key}
                className="dz-tokens-part"
                data-pattern={pattern}
                style={{ flexGrow: tokens, color }}
              />
            ),
          )}
          {free > 0 ? (
            <span className="dz-tokens-free" style={{ flexGrow: free }}>
              <Wire
                signal={level === 'near' ? 'strained' : busy ? 'busy' : 'idle'}
                options={WIRE}
              />
            </span>
          ) : null}
          {level === 'over' ? (
            <span
              className="dz-tokens-limit"
              style={{ '--dz-tokens-limit': `${(room / total) * 100}%` } as CSSProperties}
            />
          ) : null}
        </Meter.Track>
        {rows.length > 0 ? (
          <ul className="dz-tokens-list">
            {rows.map(({ key, label: name, note, tokens, pattern, color }) => (
              <li key={key}>
                <span
                  className="dz-tokens-swatch"
                  aria-hidden="true"
                  data-pattern={pattern}
                  style={{ color }}
                />
                <span className="dz-tokens-name">
                  {name}
                  {note ? <span className="dz-tokens-note"> {note}</span> : null}
                  {key === most?.key && rows.length > 1 ? (
                    <span className="dz-tokens-most"> {words.most}</span>
                  ) : null}
                </span>
                <span className="dz-tokens-count">{tokens.toLocaleString(lang)}</span>
                <span className="dz-tokens-share">{percent(tokens)}</span>
              </li>
            ))}
            {room === 0 ? null : (
              <li className="dz-tokens-rest">
                <span className="dz-tokens-swatch" aria-hidden="true" />
                {/* In a line that is there anyway, so that nothing moves when it warns. */}
                <span className="dz-tokens-name">
                  {level === 'over' ? null : words.free}
                  {warning ? <strong className="dz-tokens-warning"> {warning}</strong> : null}
                </span>
                <span className="dz-tokens-count">{free.toLocaleString(lang)}</span>
                <span className="dz-tokens-share">{percent(free)}</span>
              </li>
            )}
          </ul>
        ) : null}
      </Meter.Root>
      <span role="status" className="dz-hidden">
        {news}
      </span>
    </>
  )
}

/** Says a warning once, when it is reached, and not with every token after that. */
function useNews(level: Level, warning: string | undefined) {
  const [news, setNews] = useState('')
  const latest = useRef(warning)
  latest.current = warning
  const before = useRef(level)
  useEffect(() => {
    if (before.current === level) return
    before.current = level
    setNews(latest.current ?? '')
  }, [level])
  return news
}
