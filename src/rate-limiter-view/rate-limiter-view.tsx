import { type CSSProperties, useEffect, useMemo, useState } from 'react'
import { Button } from '../button'
import { largest } from '../engine/geometry'
import { inDevelopment } from '../look/dev'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { Diagram, type DiagramLink } from '../picture/diagram'
import type { LinkLook } from '../picture/marks'
import { type PictureProps, Shell, TextList } from '../picture/picture'
import { useProblems } from '../picture/use-problems'
import { useFrame } from '../player'
import { Wire } from '../wire'
import { useClock } from './clock'
import {
  arrangeLimiter,
  BOX,
  FROM,
  IN,
  LEVELS,
  PASS,
  percent,
  placeDots,
  type Range,
  REFUSE,
  REFUSED,
  rangeOf,
  SERVICE,
  ticksOf,
  windowsOf,
} from './layout'
import {
  busiest,
  type LimitedRequest,
  type RateLimit,
  type RateLimiterFrame,
  readLimit,
  runLimit,
} from './limit'
import './rate-limiter-view.css'

export interface RateLimiterLabels {
  /** Names the place that the requests come from. */
  requests: string
  service: string
  refused: string
  kinds: Readonly<Record<RateLimit['kind'], string>>
  /** The rule in a few words. */
  rule: (rule: RateLimit, seconds: (time: number) => string) => string
  /** What is in the bucket or the window. */
  inside: (kind: RateLimit['kind'], count: string, of: string) => string
  /** Before any request. */
  start: string
  /** In a step without a request. */
  nothing: string
  passed: (count: number, left: number) => string
  /** For a leaky bucket. `time` is how long the last of them waits. */
  waits: (count: number, time: string) => string
  /** `time` is how long to wait before the next try. */
  wasRefused: (count: number, time: string | undefined) => string
  /** The most requests that reached the service within some time. */
  busiest: (count: number, time: string) => string
  /** Requests that are too many to draw. */
  undrawn: (count: number) => string
  /** One request, for assistive technology. */
  request: (at: string, passed: boolean, through: string | undefined) => string
  send: string
  /** Sends a few requests at the same moment. */
  burst: (count: number) => string
  clear: string
}

export interface RateLimiterViewProps
  extends Omit<PictureProps<RateLimiterFrame, never>, 'markLabels'> {
  /** What decides, for example `{ kind: 'token-bucket', size: 4, refill: 2 }`. */
  rule: RateLimit
  /**
   * When each request comes, in seconds. Another rule can get the same ones, to compare the two.
   * Without this the reader sends requests with a button.
   */
  requests?: readonly number[] | undefined
  /** A story to play, for example from `limiterFrames`. Without it all `requests` have come. */
  frames?: readonly RateLimiterFrame[] | undefined
  /** Seconds that the time line shows. */
  span?: number | undefined
  /** Called with the answer when the reader sends a request. */
  onRequest?: ((request: LimitedRequest) => void) | undefined
  labels?: Partial<RateLimiterLabels> | undefined
}

const several = (count: number, one: string, more: string) => `${count} ${count === 1 ? one : more}`
const ENGLISH: RateLimiterLabels = {
  requests: 'requests',
  service: 'service',
  refused: 'refused',
  kinds: {
    'token-bucket': 'token bucket',
    'leaky-bucket': 'leaky bucket',
    'fixed-window': 'fixed window',
    'sliding-window': 'sliding window',
  },
  rule: (rule, seconds) => {
    if (rule.kind === 'token-bucket') return `${rule.refill} new in ${seconds(1)}`
    if (rule.kind === 'leaky-bucket') return `${rule.leak} leave in ${seconds(1)}`
    return `${rule.limit} in ${seconds(rule.window)}`
  },
  inside: (kind, count, of) => {
    if (kind === 'token-bucket') return `${count} of ${of} tokens`
    return `${count} of ${of} ${kind === 'leaky-bucket' ? 'wait' : 'used'}`
  },
  start: 'No request has come yet.',
  nothing: 'No new request.',
  passed: (count, left) =>
    `${several(count, 'request passes', 'requests pass')}. ${left === 0 ? 'No room for more.' : `Room for ${left} more.`}`,
  waits: (count, time) =>
    count === 1
      ? `1 request waits in the bucket, for ${time}.`
      : `${count} requests wait in the bucket, the last one for ${time}.`,
  wasRefused: (count, time) =>
    `${count} refused: too many requests.${time ? ` Try again in ${time}.` : ''}`,
  busiest: (count, time) => `${count} within ${time}`,
  undrawn: (count) => `${count} not drawn`,
  request: (at, passed, through) => {
    if (!passed) return `${at}: refused, too many requests`
    return through ? `${at}: passed, reaches the service at ${through}` : `${at}: passed`
  },
  send: 'Send a request',
  burst: (count) => `Send ${count} at once`,
  clear: 'Start over',
}

/** Tokens or places that are drawn one by one. More of them are a bar. */
const MOST_PLACES = 24
/** Requests that are named for assistive technology, the latest ones. */
const MOST_LINES = 40
const BURST = 5
/** Seconds for which a wire shows what just happened, when the reader sends the requests. */
const FRESH = 0.6
const NONE: readonly number[] = []
const AXIS = { glow: 0, strands: 1 } as const
const AT_ONCE = 1e6

/** Why some requests pass and others hear "too many requests". */
export function RateLimiterView({
  rule: asked,
  requests,
  frames,
  span,
  onRequest,
  step,
  labels,
  describe,
  className,
  style,
  ...rest
}: RateLimiterViewProps) {
  const { frame, step: index, played } = useFrame(frames ?? [], step)
  const { motion } = useDotzy()
  const say = { ...ENGLISH, ...labels }
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)
  const unit = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'second',
    unitDisplay: 'narrow',
    maximumFractionDigits: 2,
  })
  const seconds = (time: number) => unit.format(time)

  // Pages often write these inside JSX, so they are new objects in every render.
  const source = JSON.stringify(asked)
  const { rule, problems } = useMemo(() => readLimit(JSON.parse(source) as RateLimit), [source])
  const odd = (requests ?? NONE).filter((time) => !Number.isFinite(time)).length
  const told = JSON.stringify(
    inDevelopment()
      ? [
          ...problems,
          ...(odd > 0 ? [`${odd} of \`requests\` are no numbers, so they are left out`] : []),
        ]
      : [],
  )
  useEffect(() => {
    for (const problem of JSON.parse(told) as string[]) console.warn(`RateLimiterView: ${problem}.`)
  }, [told])
  useProblems('RateLimiterView', frames ?? [], ({ now }) =>
    Number.isFinite(now) ? [] : [`\`now\` is ${now}, but needs seconds`],
  )

  const isTry = !requests && !frames
  const [sent, setSent] = useState(NONE)
  const times = isTry ? sent : (requests ?? NONE)
  const lastSent = sent.at(-1)
  // Only this may start the clock: something is on its way to its rest.
  const until =
    isTry && lastSent !== undefined ? Math.max(runLimit(rule, sent).rest, lastSent + FRESH) : 0
  const clock = useClock(until)

  const whole = JSON.stringify(times)
  const all = useMemo(() => runLimit(rule, JSON.parse(whole) as number[]).decisions, [rule, whole])
  const lastAt = all.at(-1)?.at ?? 0
  const frameNow = (one: RateLimiterFrame | undefined) =>
    one && Number.isFinite(one.now) ? one.now : undefined
  const now = isTry ? clock.now : (frameNow(frame) ?? lastAt)
  const { decisions, inside } = useMemo(
    () => runLimit(rule, JSON.parse(whole) as number[], now),
    [rule, whole, now],
  )

  // What is new in this step, or was a moment ago.
  let since = Number.NEGATIVE_INFINITY
  if (isTry) since = now - FRESH
  else if (frame && index > 0) since = frameNow(frames?.[index - 1]) ?? since
  const isNew = (time: number | undefined) => time !== undefined && time > since && time <= now
  const came = decisions.filter(({ at }) => isNew(at))
  const reached = decisions.flatMap(({ through }) =>
    through !== undefined && through <= now ? [through] : [],
  )
  const refused = decisions.filter(({ passed }) => !passed)
  const waits = rule.kind === 'leaky-bucket'

  const lookOf = (count: number, fresh: boolean, signal: LinkLook['signal'] = 'lit'): LinkLook =>
    fresh ? { signal, strands: 3, turn: count } : { signal: 'idle', strands: 3 }
  const links: DiagramLink[] = [
    { key: IN, from: FROM, to: BOX, look: lookOf(decisions.length, came.length > 0), arrow: true },
    {
      key: PASS,
      from: BOX,
      to: SERVICE,
      look: lookOf(reached.length, reached.some(isNew)),
      arrow: true,
    },
    {
      key: REFUSE,
      from: BOX,
      to: REFUSED,
      look: lookOf(
        refused.length,
        came.some(({ passed }) => !passed),
        'failed',
      ),
      arrow: true,
    },
  ]

  const size = 'size' in rule ? rule.size : rule.limit
  const held = Math.max(0, inside(now))
  const level = say.inside(rule.kind, number.format(Math.floor(held)), number.format(size))
  const nodes = [
    {
      id: FROM,
      content: (
        <span className="dz-limiter-end">
          {say.requests}
          <strong>{number.format(decisions.length)}</strong>
        </span>
      ),
    },
    {
      id: BOX,
      content: (
        <span className="dz-limiter-box">
          <strong>{say.kinds[rule.kind]}</strong>
          <small>{say.rule(rule, seconds)}</small>
          <Places kind={rule.kind} size={size} held={held} />
          <small>{level}</small>
        </span>
      ),
    },
    {
      id: SERVICE,
      content: (
        <span className="dz-limiter-end" data-start="">
          {say.service}
          <strong>
            <Icon name="check" />
            {number.format(reached.length)}
          </strong>
        </span>
      ),
    },
    {
      id: REFUSED,
      content: (
        <span className="dz-limiter-end" data-start="" data-wrong={refused.length > 0 || undefined}>
          {say.refused}
          <strong>
            <Icon name="close" />
            {number.format(refused.length)}
          </strong>
        </span>
      ),
    },
  ]

  // The last answer stays there until the next request. It must not change with the clock.
  const answered = isTry ? all.filter(({ at }) => at === lastAt) : came
  const verdict = verdictOf(answered, waits, say, seconds)

  const window = 'window' in rule ? rule.window : 1
  const length = span !== undefined && span > 0 && Number.isFinite(span) ? span : undefined
  let range: Range
  if (isTry) {
    const wide = length ?? 4 * window
    const over = Math.max(0, now - wide)
    // Without motion it turns pages, instead of running along.
    const from = motion === 'off' ? (Math.ceil((over / wide) * 4) * wide) / 4 : over
    range = { from, to: from + wide }
  } else {
    range = rangeOf(
      [
        ...(frames ?? []).flatMap((one) => frameNow(one) ?? []),
        ...all.flatMap(({ at, through = at }) => [at, through]),
      ],
      window,
    )
    if (length) range = { from: range.from, to: range.from + length }
  }

  const send = (count: number) => {
    const at = clock.read()
    const next = [...sent, ...Array<number>(count).fill(at)]
    setSent(next)
    for (const one of runLimit(rule, next).decisions.slice(-count)) onRequest?.(one)
  }

  return (
    <Shell
      {...rest}
      className={className ? `dz-limiter ${className}` : 'dz-limiter'}
      style={style}
      caption={played ? undefined : frame?.caption}
      legend={[]}
    >
      {isTry ? (
        <div className="dz-limiter-buttons">
          <Button onClick={() => send(1)}>{say.send}</Button>
          <Button variant="quiet" onClick={() => send(BURST)}>
            {say.burst(BURST)}
          </Button>
          <Button
            variant="quiet"
            disabled={sent.length === 0}
            focusableWhenDisabled
            onClick={() => {
              setSent(NONE)
              clock.reset()
            }}
          >
            {say.clear}
          </Button>
        </div>
      ) : null}
      <Diagram label={rest.label} nodes={nodes} links={links} place={arrangeLimiter} />
      <div ref={clock.ref}>
        <TimeLine
          all={all}
          now={now}
          range={range}
          rule={rule}
          window={window}
          tall={isTry}
          say={say}
          seconds={seconds}
        />
      </div>
      <p className="dz-limiter-verdict" role={isTry ? 'status' : undefined}>
        {answered.length === 0 ? (decisions.length > 0 ? say.nothing : say.start) : null}
        {verdict.passed}
        {verdict.passed && verdict.refused ? ' ' : null}
        {verdict.refused ? <span data-wrong="">{verdict.refused}</span> : null}
      </p>
      <TextList
        lines={
          frame && describe
            ? [describe(frame)]
            : [
                `${say.kinds[rule.kind]}, ${say.rule(rule, seconds)}: ${level}`,
                ...decisions
                  .slice(-MOST_LINES)
                  .map(({ at, passed, through }) =>
                    say.request(
                      seconds(at),
                      passed,
                      through !== undefined && through > at ? seconds(through) : undefined,
                    ),
                  ),
              ]
        }
      />
    </Shell>
  )
}

function verdictOf(
  answered: readonly LimitedRequest[],
  waits: boolean,
  say: RateLimiterLabels,
  seconds: (time: number) => string,
) {
  const passed = answered.filter((one) => one.passed)
  const refused = answered.filter((one) => !one.passed)
  const [lastIn, lastOut] = [passed.at(-1), refused.at(-1)]
  const waitOf = (until: number | undefined, at: number) =>
    until === undefined ? undefined : seconds(until - at)
  const wait = waits && lastIn ? waitOf(lastIn.through, lastIn.at) : undefined
  return {
    passed: lastIn
      ? wait
        ? say.waits(passed.length, wait)
        : say.passed(passed.length, lastIn.left)
      : null,
    refused: lastOut ? say.wasRefused(refused.length, waitOf(lastOut.again, lastOut.at)) : null,
  }
}

/** Tokens, waiting requests or used places, one dot for each. */
function Places({ kind, size, held }: { kind: RateLimit['kind']; size: number; held: number }) {
  const isBucket = kind === 'token-bucket' || kind === 'leaky-bucket'
  if (size > MOST_PLACES)
    return (
      <span className="dz-limiter-places" data-bucket={isBucket || undefined} data-many="">
        <span
          className="dz-limiter-bar dz-fill"
          style={{ width: `${Math.round((held / size) * 1e4) / 100}%` }}
        />
      </span>
    )
  const across = size <= 5 ? size : Math.min(5, Math.ceil(Math.sqrt(size * 1.6)))
  return (
    <span
      className="dz-limiter-places"
      data-bucket={isBucket || undefined}
      style={{ '--dz-limiter-across': Math.max(1, across) } as CSSProperties}
    >
      {Array.from({ length: size }, (_, i) => {
        // The next token grows until it is whole.
        const part = Math.round(Math.min(1, Math.max(0, held - i)) * 100)
        return (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: a place never moves
            key={i}
            className="dz-limiter-place"
            data-full={part === 100 || undefined}
            style={{ '--dz-limiter-part': `${part}%` } as CSSProperties}
          />
        )
      })}
    </span>
  )
}

interface TimeLineProps {
  all: readonly LimitedRequest[]
  now: number
  range: Range
  rule: RateLimit
  /** Seconds for which the busiest moment is looked for. */
  window: number
  /** Keeps room for every level, because nobody knows what comes. */
  tall: boolean
  say: RateLimiterLabels
  seconds: (time: number) => string
}

/** What reached the service and what was refused, each at its time. */
function TimeLine({ all, now, range, rule, window, tall, say, seconds }: TimeLineProps) {
  // All of them get a place, so a dot does not move when a later one comes.
  const { dots, undrawn } = placeDots(
    all.flatMap(({ request, at, passed, through }) =>
      passed && through === undefined ? [] : [{ request, passed, at: through ?? at }],
    ),
    range,
  )
  const levels = tall
    ? LEVELS
    : largest(
        dots.map(({ level }) => level + 1),
        3,
      )
  const reached = all.flatMap(({ through }) =>
    through !== undefined && through <= now && through >= range.from ? [through] : [],
  )
  const most = busiest(reached, window)
  const isOver = 'limit' in rule && most !== undefined && most.count > rule.limit
  const at = (time: number) => `${percent(time, range)}%`
  const wide = (part: Range) => `${percent(range.from + part.to - part.from, range)}%`
  const usedIn = ({ from, to }: Range) =>
    all.filter((one) => one.passed && one.at <= now && one.at >= from && one.at < to).length

  let windows: Range[] = []
  if (rule.kind === 'fixed-window') windows = windowsOf(range, rule.window)
  else if (rule.kind === 'sliding-window') windows = [{ from: now - rule.window, to: now }]
  const labelled = windows.length <= 6
  const spot = most ? Math.min(100, Math.max(0, percent((most.from + most.to) / 2, range))) : 0

  return (
    <div className="dz-limiter-time" aria-hidden="true">
      <div
        className="dz-limiter-field"
        data-named={tall || 'limit' in rule || undefined}
        style={{ '--dz-limiter-levels': levels } as CSSProperties}
      >
        {windows.map((part) => (
          <span
            key={rule.kind === 'fixed-window' ? part.from : 'last'}
            className="dz-limiter-window"
            data-now={(part.from <= now && now <= part.to) || undefined}
            style={{ left: at(part.from), width: wide(part) }}
          >
            {labelled && 'limit' in rule
              ? `${rule.kind === 'fixed-window' ? usedIn(part) : all.filter((one) => one.passed && one.at <= now && one.at > part.from + 1e-6).length}/${rule.limit}`
              : null}
          </span>
        ))}
        {dots
          .filter((dot) => dot.at <= now)
          .map(({ request, left, level, passed }) => (
            <span
              key={request}
              className="dz-limiter-dot"
              data-wrong={!passed || undefined}
              style={{ left: `${left}%`, '--dz-limiter-level': level } as CSSProperties}
            >
              {passed ? null : <Icon name="close" />}
            </span>
          ))}
      </div>
      <Wire
        className="dz-limiter-wire"
        value={Math.min(1, Math.max(0, percent(now, range) / 100))}
        rate={AT_ONCE}
        options={AXIS}
      />
      <div className="dz-limiter-ticks">
        {ticksOf(range).map((time) => (
          <span key={time} style={{ left: at(time), translate: `-${at(time)} 0` }}>
            {seconds(time)}
          </span>
        ))}
      </div>
      <div className="dz-limiter-most" data-over={isOver || undefined}>
        {most && most.count > 1 ? (
          <>
            <span className="dz-limiter-reach" style={{ left: at(most.from), width: wide(most) }} />
            <span style={{ left: `${spot}%`, translate: `-${spot}% 0` }}>
              {say.busiest(most.count, seconds(window))}
            </span>
          </>
        ) : null}
        {undrawn > 0 ? <small>{say.undrawn(undrawn)}</small> : null}
      </div>
    </div>
  )
}
