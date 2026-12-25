import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Card } from '../card'
import { Progress } from '../progress'
import { Select } from '../select'
import { DotPet, type DotPetKind, type DotPetMood } from '.'

const goods = [
  { name: 'Fern in a clay pot', price: '14.00', about: 'Likes shade and a little water.' },
  { name: 'Watering can', price: '22.50', about: 'Holds a litre. Does not drip.' },
  { name: 'Seeds for one balcony', price: '6.00', about: 'Marigold, basil and beans.' },
]

/** The cat walks on the cards, and is glad about everything that is bought. */
function Shop() {
  const [basket, setBasket] = useState(0)
  const [glad, setGlad] = useState(false)
  useEffect(() => {
    if (basket === 0) return
    setGlad(true)
    const timer = setTimeout(() => setGlad(false), 3200)
    return () => clearTimeout(timer)
  }, [basket])
  return (
    <div>
      <p style={{ margin: '0 0 44px' }}>
        <b>Clay and Fern</b>, {basket === 0 ? 'your basket is empty' : `${basket} in your basket`}
      </p>
      <DotPet name="Miso" walks mood={glad ? 'happy' : undefined} />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 230px), 1fr))',
          gap: 20,
        }}
      >
        {goods.map(({ name, price, about }) => (
          <Card
            key={name}
            title={name}
            description={price}
            footer={
              <Button variant="quiet" onClick={() => setBasket((n) => n + 1)}>
                Add to basket
              </Button>
            }
          >
            {about}
          </Card>
        ))}
      </div>
    </div>
  )
}

type Sending = 'idle' | 'busy' | 'done' | 'failed'

const DOG: Record<Sending, { mood: DotPetMood | undefined; says: string }> = {
  idle: { mood: undefined, says: 'Biscuit waits for your photos.' },
  busy: { mood: 'busy', says: 'Burying them on our server.' },
  done: { mood: 'happy', says: 'All twelve are safe.' },
  failed: { mood: 'worried', says: 'The line broke at photo eight.' },
}

function Photos() {
  const [state, setState] = useState<Sending>('idle')
  const [sent, setSent] = useState(0)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)
  useEffect(() => () => clearInterval(timer.current), [])

  const send = (breaksAt: number) => {
    clearInterval(timer.current)
    setState('busy')
    setSent(0)
    let count = 0
    timer.current = setInterval(() => {
      count++
      setSent(count)
      if (count < 12 && count < breaksAt) return
      clearInterval(timer.current)
      setState(count < 12 ? 'failed' : 'done')
    }, 450)
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px 32px', alignItems: 'end' }}>
      <DotPet kind="dog" name="Biscuit" size={4} mood={DOG[state].mood} />
      <div style={{ flex: '1 1 260px', maxWidth: 420 }}>
        <Progress
          label={DOG[state].says}
          value={sent / 12}
          signal={state === 'failed' ? 'failed' : state === 'idle' ? 'idle' : undefined}
          color="good"
        />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 28px', marginTop: 16 }}>
          <Button variant="quiet" disabled={state === 'busy'} onClick={() => send(12)}>
            Send 12 photos
          </Button>
          <Button variant="quiet" disabled={state === 'busy'} onClick={() => send(8)}>
            Send on a bad line
          </Button>
        </div>
      </div>
    </div>
  )
}

const kinds: { kind: DotPetKind; name: string }[] = [
  { kind: 'cat', name: 'Miso' },
  { kind: 'dog', name: 'Biscuit' },
  { kind: 'bird', name: 'Pip' },
  { kind: 'frog', name: 'Moss' },
]

const ROBOT = `
.....oo.....
.....##.....
..########..
.##########.
.##@@##@@##.
.##@@##@@##.
.##########.
..########..
....####....
.##########.
##.++++++.##
##.++++++.##
...######...
...##..##...
..###..###..`

const moods = ['as it likes', 'busy', 'happy', 'worried', 'asleep'] as const

function All() {
  const [chosen, setChosen] = useState<(typeof moods)[number]>('as it likes')
  const mood = chosen === 'as it likes' ? undefined : chosen
  return (
    <div>
      <div style={{ maxWidth: 260 }}>
        <Select
          label="mood"
          options={moods.map((value) => ({ value, label: value }))}
          value={chosen}
          onValueChange={setChosen}
        />
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '56px 56px',
          alignItems: 'end',
          marginTop: 56,
        }}
      >
        {kinds.map(({ kind, name }) => (
          <div key={kind} style={{ display: 'flex', gap: 8, alignItems: 'end' }}>
            <DotPet kind={kind} name={name} size={5} mood={mood} />
            <DotPet kind={kind} name={`little ${name}`} size={2} mood={mood} />
          </div>
        ))}
        <DotPet picture={ROBOT} name="your own robot" size={4} color="accent" mood={mood} />
      </div>
    </div>
  )
}

function DotPetDemo() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 56, width: '100%' }}>
      <Shop />
      <Photos />
      <All />
    </div>
  )
}

export default {
  title: 'DotPet',
  order: 146.7,
  wide: true,
  note: 'A cat, a dog, a bird or a frog for your page. It looks at the pointer, washes, yawns and falls asleep. Press it to stroke it, let it walk on a card, or let it show how the work goes.',
  code: '<DotPet name="Miso" />\n<DotPet kind="frog" walks />\n<DotPet kind="dog" mood={uploading ? \'busy\' : undefined} />',
  Demo: DotPetDemo,
} satisfies Demo
