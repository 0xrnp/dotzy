import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { type QueueFrame, QueueView } from '.'

const UPLOADS = 'uploads'
const [FIRST, SECOND] = ['worker 1', 'worker 2'] as const

/** Photos come faster than two workers can finish them, until the queue is full. */
export function rushFrames(limit: number): QueueFrame[] {
  const queue = [3]
  const holds = { [UPLOADS]: 4, [FIRST]: 1, [SECOND]: 2 }
  const frame = (caption: string, more: Partial<QueueFrame> = {}): QueueFrame => ({
    caption,
    queue: [...queue],
    holds: { ...holds },
    ...more,
  })
  /** The photo at the door goes in, and the next one comes. Returns the one that went in. */
  const enter = () => {
    const photo = holds[UPLOADS]
    queue.push(photo)
    holds[UPLOADS] = photo + 1
    return photo
  }

  const frames = [frame('Both workers are busy, so photo 3 waits in the queue.')]
  while (queue.length < limit) {
    const photo = enter()
    const isFull = queue.length === limit
    const caption =
      photo === 4
        ? 'Uploads puts photo 4 in as well. It can go on at once, because it does not wait for a worker.'
        : `Photo ${photo} goes in. They come faster than the workers finish them, so the queue grows.`
    frames.push(
      frame(isFull ? `${caption} Now it is full: ${limit} may wait, and not more.` : caption, {
        marks: { active: [photo] },
      }),
    )
  }
  const next = holds[UPLOADS]
  frames.push(
    frame(
      `Photo ${next} does not fit, so uploads has to wait with it. The slow part now slows down the fast one. That is called back pressure.`,
      { marks: { active: [next] } },
    ),
  )
  const oldest = queue.shift() ?? 0
  holds[FIRST] = oldest
  frames.push(
    frame(
      `Worker 1 has finished photo 1 and takes the one that has waited longest, photo ${oldest}.`,
      { marks: { active: [oldest] } },
    ),
  )
  enter()
  frames.push(
    frame(`One place is free, so photo ${next} goes in, and the queue is full again.`, {
      marks: { active: [next] },
    }),
  )
  frames.push(
    frame(
      'A queue helps with a rush that ends. When photos always come faster than they are finished, it only fills up. Then you need more workers, or fewer photos.',
    ),
  )
  return frames
}

const TIMES = ['first', 'second', 'third', 'fourth', 'fifth']

/** One photo that can never be read, and gets only so many tries. */
export function retryFrames(tries: number): QueueFrame[] {
  const queue = [1, 2]
  const dead: number[] = []
  let photo: number | null = null
  const frame = (caption: string, note = '', more: Partial<QueueFrame> = {}): QueueFrame => ({
    caption,
    queue: [...queue],
    holds: { [FIRST]: photo },
    dead: [...dead],
    notes: { [FIRST]: note },
    ...more,
  })
  const take = () => {
    photo = queue.shift() ?? null
  }

  const frames = [
    frame('Two photos wait. The file of photo 1 is damaged, but nobody knows that yet.'),
  ]
  for (let nth = 1; nth <= tries; nth++) {
    take()
    frames.push(
      frame(
        nth === 1
          ? 'The worker takes photo 1 and tries to read it.'
          : `Now photo 1 again, for the ${TIMES[nth - 1]} time.`,
        `try ${nth} of ${tries}`,
        { marks: { active: [1] } },
      ),
    )
    frames.push(
      frame(
        nth === 1
          ? 'It fails. That can be bad luck, such as a network that was away for a moment, so it is worth another try.'
          : 'It fails again.',
        `try ${nth} of ${tries}`,
        { marks: { wrong: [1] } },
      ),
    )
    photo = null
    if (nth === tries) break
    queue.push(1)
    frames.push(
      frame(
        nth === 1
          ? 'Photo 1 goes to the end of the queue, so photo 2 does not have to wait for it.'
          : 'Back to the end. Most queues wait a little longer before each new try.',
      ),
    )
    if (queue[0] !== 2) continue
    take()
    frames.push(frame('Photo 2 is fine, and is finished in the meantime.'))
    photo = null
  }
  dead.push(1)
  frames.push(
    frame(
      `${tries} tries are enough. Photo 1 goes to the dead letters, where a person can look at it.`,
      '',
      { marks: { wrong: [1] } },
    ),
  )
  frames.push(
    frame(
      'Without a last try it would come back for ever, and keep a worker busy with something that can never succeed.',
    ),
  )
  return frames
}

const stories = {
  rush: { frames: rushFrames(4), producers: [UPLOADS], workers: [FIRST, SECOND] },
  retry: { frames: retryFrames(3), producers: [], workers: [FIRST] },
}

function QueueViewDemo() {
  const [story, setStory] = useState<keyof typeof stories>('rush')
  const { frames, producers, workers } = stories[story]
  return (
    <div style={{ width: '100%', display: 'grid', gap: 28 }}>
      <SegmentedControl
        label="what happens"
        value={story}
        onValueChange={setStory}
        options={[
          { value: 'rush', label: 'a rush' },
          { value: 'retry', label: 'a photo that fails' },
        ]}
      />
      <Player key={story} label="Photos that wait to be made smaller" frames={frames}>
        <QueueView
          label="Queue of photos"
          producers={producers}
          workers={workers}
          limit={4}
          frames={frames}
        />
      </Player>
    </div>
  )
}

export default {
  title: 'QueueView',
  order: 116.1,
  wide: true,
  note: 'Producers, a queue with a limit, and workers. Items run along the wires, wait when it is full, come back after a failure, and end with the dead letters.',
  code: `<QueueView
  label="Queue"
  producers={['shop']}
  workers={['worker 1']}
  limit={3}
  frames={[
    { caption: 'Order 3 waits outside.', queue: [2], holds: { shop: 3, 'worker 1': 1 } },
    { caption: 'It goes in.', queue: [2, 3], holds: { 'worker 1': 1 } },
  ]}
/>`,
  Demo: QueueViewDemo,
} satisfies Demo
