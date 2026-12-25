import type { CSSProperties } from 'react'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { type LinkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell, TextList } from '../picture/picture'
import { useBefore } from '../picture/use-before'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { useTravel } from '../queue-view/travel'
import { arrangeLoop, headKey, itemKey, OUTPUT } from './layout'
import { AREAS, type Area, routesOf, WAYS } from './ways'
import './event-loop-view.css'

type Name = string | number

/**
 * One step, as plain JSON. A function keeps its name while it moves from one place to another. For
 * example `{ "caption": "Microtasks go first.", "stack": ["then"], "tasks": ["timer"] }`.
 */
export interface EventLoopFrame extends Frame {
  /** What runs. The last one was called last, and is the one that runs now. */
  stack: readonly Name[]
  /** Callbacks of promises that can run, the next one first. */
  microtasks?: readonly Name[] | undefined
  /** Other callbacks that can run, such as those of timers and clicks, the next one first. */
  tasks?: readonly Name[] | undefined
  /** What the browser or Node waits for, such as timers and requests. */
  waiting?: readonly Name[] | undefined
  /** What was printed so far. */
  output?: readonly Name[] | undefined
  /** Functions that carry a mark. */
  marks?: Marks<Name> | undefined
}

export interface EventLoopWords extends Record<Area | 'output', string> {
  empty: string
  /** Functions that are too many to draw. */
  more: (count: number) => string
}

export interface EventLoopViewProps extends PictureProps<EventLoopFrame, Mark> {
  /** One picture for each step. */
  frames: readonly EventLoopFrame[]
  /** Its words, for another language. */
  words?: Partial<EventLoopWords> | undefined
}

const WORDS: EventLoopWords = {
  stack: 'call stack',
  microtasks: 'microtasks',
  tasks: 'tasks',
  waiting: 'waits elsewhere',
  output: 'printed',
  empty: 'empty',
  more: (count) => `${count} more`,
}
const LONGEST = 14
/** Functions that are drawn at most in one area. */
const MOST = 8
/** Between two things that were printed. */
const BETWEEN = '  '
/** The height of an item, which the CSS has too. */
const ITEM = 34

const namesIn = (frame: EventLoopFrame, area: Area) => (frame[area] ?? []).map(String)
/** The first ones of a queue, and the last ones of the stack. */
const drawnOf = (frame: EventLoopFrame, area: Area) =>
  area === 'stack' ? namesIn(frame, area).slice(-MOST) : namesIn(frame, area).slice(0, MOST)
function spotsOf(frame: EventLoopFrame | undefined): Map<string, Area> {
  if (!frame) return new Map()
  return new Map(AREAS.flatMap((area) => drawnOf(frame, area).map((name) => [name, area] as const)))
}

/** The call stack, the two queues, and what waits elsewhere, one step at a time. */
export function EventLoopView({
  frames,
  step,
  words,
  markLabels,
  describe,
  className,
  style,
  ...rest
}: EventLoopViewProps) {
  const { frame, step: index, played } = useFrame(frames, step)
  const before = useBefore(frame)
  const say = { ...WORDS, ...words }
  const spots = spotsOf(frame)
  const travel = useTravel(frame, before ? routesOf(spotsOf(before), spots) : new Map())
  useProblems('EventLoopView', frames, (one) => {
    const names = AREAS.flatMap((area) => namesIn(one, area))
    return [
      ...repeated(names),
      ...unknown(
        Object.values(one.marks ?? {}).flatMap((some) => some ?? []),
        new Set(names),
        'in `marks`, function',
      ),
    ]
  })
  if (!frame) return null

  const marks = readMarks(frame.marks)
  const last = frames[index - 1]
  const passed = new Set(
    last
      ? [...routesOf(spotsOf(last), spots).values()].flatMap(({ wires, reversed }) =>
          reversed ? [] : wires,
        )
      : [],
  )
  // The same room in every frame, so nothing moves but the functions.
  const most = (area: Area) =>
    frames.reduce((count, one) => Math.max(count, drawnOf(one, area).length), 1)
  const places = Math.max(2, most('microtasks'), most('tasks'), most('waiting'))
  const letters = frames.reduce(
    (long, one) =>
      [...spotsOf(one).keys()].reduce((most, { length }) => Math.max(most, length), long),
    1,
  )
  const output = frame.output ?? []
  const longest = frames
    .map((one) => (one.output ?? []).join(BETWEEN))
    .reduce((long, text) => (text.length > long.length ? text : long), '')
  const hasOutput = frames.some((one) => one.output !== undefined)
  const running = frame.stack.at(-1)

  const links = WAYS.map(({ key, from, to }): DiagramLink => {
    const look: LinkLook = passed.has(key)
      ? { signal: 'lit', strands: 3, turn: index }
      : { signal: 'idle', strands: 3 }
    return { key, from, to, look, arrow: true }
  })
  const head = (area: Area | 'output', more = 0): DiagramNode => ({
    id: headKey(area),
    content: (
      <span className="dz-loop-head">
        {say[area]}
        {more > 0 ? `, ${say.more(more)}` : null}
      </span>
    ),
  })
  const nodes: DiagramNode[] = [
    ...AREAS.flatMap((area) => [
      head(area, namesIn(frame, area).length - drawnOf(frame, area).length),
      {
        id: area,
        content: (
          <span
            className="dz-loop-area"
            data-area={area}
            style={
              area === 'stack' ? ({ '--dz-loop-places': most(area) } as CSSProperties) : undefined
            }
          />
        ),
      },
    ]),
    ...(hasOutput
      ? [
          head('output'),
          {
            id: OUTPUT,
            content: (
              <span className="dz-loop-output" data-room={longest}>
                <span>{output.join(BETWEEN)}</span>
              </span>
            ),
          },
        ]
      : []),
    ...[...spots.keys()].map((name) => ({
      id: itemKey(name),
      content: (
        <span
          ref={travel.ref(name)}
          className="dz-loop-item dz-picture-box"
          data-mark={marks.get(name)}
          data-running={(spots.get(name) === 'stack' && name === String(running)) || undefined}
        >
          <span>{name}</span>
        </span>
      ),
    })),
  ]

  const lines = describe
    ? [describe(frame)]
    : [
        ...AREAS.map((area) => {
          const names = drawnOf(frame, area).map(
            (name) => `${name}${markText(marks.get(name), markLabels)}`,
          )
          const more = namesIn(frame, area).length - names.length
          const all = [...names, ...(more > 0 ? [say.more(more)] : [])]
          return `${say[area]}: ${all.length > 0 ? all.join('; ') : say.empty}`
        }),
        ...(hasOutput ? [`${say.output}: ${output.join(', ') || say.empty}`] : []),
      ]

  const active = [...marks].flatMap(([name, mark]) =>
    mark === 'active' && spots.has(name) ? [name] : [],
  )
  const about = active.length > 0 || running === undefined ? active : [String(running)]
  const drawn = {
    stack: drawnOf(frame, 'stack'),
    microtasks: drawnOf(frame, 'microtasks'),
    tasks: drawnOf(frame, 'tasks'),
    waiting: drawnOf(frame, 'waiting'),
    hasOutput,
  }
  return (
    <Shell
      {...rest}
      className={className ? `dz-loop ${className}` : 'dz-loop'}
      style={
        {
          ...style,
          '--dz-loop-letters': Math.min(LONGEST, letters),
          '--dz-loop-places': places,
          '--dz-loop-head': Math.max(...AREAS.map((area) => say[area].length)),
        } as CSSProperties
      }
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes) => {
          const width = sizes.node('stack').width - 14
          return travel.keep(arrangeLoop(drawn, sizes, { width, height: ITEM }))
        }}
        focus={about.map(itemKey)}
      />
      <TextList lines={lines} />
    </Shell>
  )
}
