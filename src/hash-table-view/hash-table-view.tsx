import type { CSSProperties } from 'react'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { type LinkLook, type Mark, type Marks, readMarks } from '../picture/marks'
import { legendOf, markText, type PictureProps, Shell, TextList } from '../picture/picture'
import { useBefore } from '../picture/use-before'
import { repeated, unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import type { Route } from '../queue-view/spots'
import { useTravel } from '../queue-view/travel'
import {
  arrangeHash,
  bucketKey,
  chainKey,
  HASH,
  HEAD,
  hopKey,
  itemKey,
  KEY,
  ROOM,
  SUM,
} from './layout'
import './hash-table-view.css'

type Name = string | number

/**
 * One step, as plain JSON. For example `{ "caption": "Both belong in bucket 0.",
 * "buckets": [["cup", "bowl"], null, "tea", null], "key": "bowl", "hash": 52 }`.
 */
export interface HashTableFrame extends Frame {
  /**
   * What is in every bucket: nothing, one key, or a chain of keys. A key that stands in another
   * bucket in the next frame moves there, so growing is a frame with more buckets.
   */
  buckets: readonly (Name | null | readonly Name[])[]
  /** The key that the step is about. When it is new in the table, it comes in along the wire. */
  key?: Name | undefined
  /** Its hash, a whole number. The wire leads to the bucket that remains after dividing by their number. */
  hash?: number | undefined
  /**
   * Open addressing: the buckets that were looked at one after another. The first one is where the
   * hash leads.
   */
  probes?: readonly number[] | undefined
  /** Keys that carry a mark. */
  marks?: Marks<Name> | undefined
}

export interface HashTableWords {
  /** Stands above the table. */
  size: (keys: number, buckets: number) => string
  /** Stands on the wire from the key to its bucket. */
  sum: (hash: number, buckets: number, bucket: number) => string
  /** Buckets that are too many to draw. */
  more: (count: number) => string
  /** For assistive technology. */
  bucket: (index: number) => string
  empty: string
  probes: (buckets: string) => string
}

export interface HashTableViewProps extends PictureProps<HashTableFrame, Mark> {
  /** One picture for each step. */
  frames: readonly HashTableFrame[]
  /** Its words, for another language. */
  words?: Partial<HashTableWords> | undefined
}

const many = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`
const WORDS: HashTableWords = {
  size: (keys, buckets) => `${many(keys, 'key')} in ${many(buckets, 'bucket')}`,
  sum: (hash, buckets, bucket) => `${hash} mod ${buckets} = ${bucket}`,
  more: (count) => `${many(count, 'more bucket')}`,
  bucket: (index) => `bucket ${index}`,
  empty: 'empty',
  probes: (buckets) => `looked at ${buckets}`,
}
const LONGEST = 12
/** Buckets that are drawn at most. */
const MOST = 32

const isMany = (bucket: HashTableFrame['buckets'][number]): bucket is readonly Name[] =>
  Array.isArray(bucket)
const chainsOf = ({ buckets }: HashTableFrame): string[][] =>
  buckets.map((bucket) => {
    if (bucket === null) return []
    return (isMany(bucket) ? bucket : [bucket]).map(String)
  })

/** Where the wire leads, and what was looked at after it, also in buckets that are not drawn. */
function probesOf({ buckets, hash, probes = [] }: HashTableFrame): readonly number[] {
  const size = buckets.length
  if (probes.length > 0) return probes.filter((at) => Number.isInteger(at) && at >= 0 && at < size)
  if (hash === undefined || !Number.isInteger(hash) || size === 0) return []
  return [((hash % size) + size) % size]
}

/** Buckets, chains or open places, and the hash that leads to one of them, one step at a time. */
export function HashTableView({
  frames,
  step,
  words,
  markLabels,
  describe,
  className,
  style,
  ...rest
}: HashTableViewProps) {
  const { frame, step: index, played } = useFrame(frames, step)
  const before = useBefore(frame)
  const say = { ...WORDS, ...words }

  const chains = frame ? chainsOf(frame).slice(0, MOST) : []
  const key = frame?.key === undefined ? undefined : String(frame.key)
  const had = new Set(before ? chainsOf(before).flat() : [])
  const comes = key !== undefined && before && !had.has(key) && chains.flat().includes(key)
  const probes = frame ? probesOf(frame) : []
  const [home] = probes
  const isHomeDrawn = home !== undefined && home < MOST
  /** From one drawn bucket to another. */
  const hops = probes.slice(1).flatMap((to, i) => {
    const from = probes[i] ?? 0
    return from < MOST && to < MOST ? [{ key: hopKey(i), from, to }] : []
  })
  const travel = useTravel(
    frame,
    new Map<string, Route>(
      comes
        ? [[key, { wires: isHomeDrawn ? [HASH, ...hops.map(({ key }) => key)] : [], from: KEY }]]
        : [],
    ),
  )
  useProblems('HashTableView', frames, (one) => {
    const keys = chainsOf(one).flat()
    const { buckets, hash, probes = [], marks = {} } = one
    const known = new Set([...keys, String(one.key)])
    return [
      ...repeated(keys),
      ...unknown(
        Object.values(marks).flatMap((some) => some ?? []),
        known,
        'in `marks`, key',
      ),
      ...probes
        .filter((at) => !(Number.isInteger(at) && at >= 0 && at < buckets.length))
        .map((at) => `in \`probes\`, there is no bucket ${at}`),
      ...(hash !== undefined && !Number.isInteger(hash)
        ? [`\`hash\` is ${hash}, but only a whole number leads to a bucket`]
        : []),
    ]
  })
  if (!frame) return null

  const marks = readMarks(frame.marks)
  const size = frame.buckets.length
  const all = frames.map(chainsOf)
  const most = {
    buckets: Math.min(MOST, Math.max(1, ...all.map((one) => one.length))),
    chain: Math.max(
      1,
      ...all.map((one) => one.reduce((long, { length }) => Math.max(long, length), 0)),
    ),
    hops: frames.some((one) => probesOf(one).length > 1),
  }
  const letters = Math.min(
    LONGEST,
    Math.max(
      1,
      ...frames.map((one, i) =>
        [...(all[i] ?? []).flat(), String(one.key ?? '')].reduce(
          (long, { length }) => Math.max(long, length),
          0,
        ),
      ),
    ),
  )
  const count = chainsOf(frame).flat().length
  const sumOf = (one: HashTableFrame) => {
    const [home] = probesOf(one)
    if (one.hash === undefined || home === undefined) return undefined
    return say.sum(one.hash, one.buckets.length, home)
  }
  const sum = sumOf(frame)
  const longest = frames.reduce((long, one) => {
    const text = sumOf(one) ?? ''
    return text.length > long.length ? text : long
  }, '')

  const lit: LinkLook = { signal: 'lit', strands: 3, turn: index }
  const past: LinkLook = { signal: 'lit', strands: 3, past: true }
  const links: DiagramLink[] = chains.flatMap((chain) => {
    const at = chain.findIndex((name) => marks.get(name) === 'active')
    return chain.slice(1).map((name, i) => ({
      key: chainKey(name),
      from: itemKey(chain[i] ?? ''),
      to: itemKey(name),
      look: i + 1 === at ? lit : i + 1 < at ? past : { signal: 'live', strands: 3 },
      arrow: true,
    }))
  })
  if (isHomeDrawn)
    links.push({
      key: HASH,
      from: KEY,
      to: bucketKey(home),
      look: probes.length > 1 ? past : lit,
      arrow: true,
      label: sum,
    })
  hops.forEach(({ key, from, to }) => {
    links.push({
      key,
      from: bucketKey(from),
      to: bucketKey(to),
      look: key === hopKey(probes.length - 2) ? lit : past,
      arrow: true,
    })
  })

  const box = (name: string, mark: string | undefined) => (
    <span
      ref={name === '' ? undefined : travel.ref(name)}
      className="dz-hash-key dz-picture-box"
      data-mark={mark}
    >
      <span>{name}</span>
    </span>
  )
  const nodes: DiagramNode[] = [
    {
      id: HEAD,
      content: (
        <span className="dz-hash-head">
          {say.size(count, size)}
          {size > MOST ? `, ${say.more(size - MOST)}` : null}
        </span>
      ),
    },
    { id: ROOM, content: <span className="dz-hash-room">{longest}</span> },
    // The wire carries it, but none leads to a bucket that is not drawn.
    ...(sum === undefined || isHomeDrawn
      ? []
      : [{ id: SUM, content: <span className="dz-hash-sum">{sum}</span> }]),
    ...chains.map((chain, at) => ({
      id: bucketKey(at),
      content: (
        <span
          className="dz-hash-bucket"
          data-seen={probes.includes(at) || undefined}
          data-taken={chain.length > 0 || undefined}
        >
          <span>{at}</span>
          <span className="dz-hash-place" />
        </span>
      ),
    })),
    {
      id: KEY,
      content: (
        <span
          className="dz-hash-key dz-picture-box"
          data-asked=""
          data-nothing={key === undefined || undefined}
        >
          <span>{key}</span>
        </span>
      ),
    },
    ...chains.flat().map((name) => ({ id: itemKey(name), content: box(name, marks.get(name)) })),
  ]

  const lines = describe
    ? [describe(frame)]
    : [
        ...(key === undefined ? [] : [sum === undefined ? key : `${key}: ${sum}`]),
        ...(probes.length > 1 ? [say.probes(probes.join(', '))] : []),
        say.size(count, size),
        ...chains.map((chain, at) => {
          const keys = chain.map((name) => `${name}${markText(marks.get(name), markLabels)}`)
          return `${say.bucket(at)}: ${keys.length > 0 ? keys.join('; ') : say.empty}`
        }),
        ...(size > MOST ? [say.more(size - MOST)] : []),
      ]

  return (
    <Shell
      {...rest}
      className={className ? `dz-hash ${className}` : 'dz-hash'}
      style={{ ...style, '--dz-hash-letters': letters } as CSSProperties}
      caption={played ? undefined : frame.caption}
      legend={legendOf(frames, markLabels)}
    >
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) =>
          travel.keep(arrangeHash({ buckets: chains, probes, most }, sizes, room))
        }
        focus={(frame.marks?.active ?? [])
          .map(String)
          .filter((name) => chains.flat().includes(name))
          .map(itemKey)}
      />
      <TextList lines={lines} />
    </Shell>
  )
}
