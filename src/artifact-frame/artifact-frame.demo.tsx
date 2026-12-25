import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { ArtifactFrame, type ArtifactState, type ArtifactVersion } from '.'

const card = (name: string, more: string) => `export function PlantCard({ plant }) {
  const thirsty = plant.daysDry > plant.limit
  return (
    <article>
      <h4>${name}</h4>
      <p>{thirsty ? 'Water it today' : 'It has enough'}</p>
${more}    </article>
  )
}
`

const later = `      <dl>
        <dt>Last water</dt>
        <dd>{plant.daysDry} days ago</dd>
        <dt>Light</dt>
        <dd>{plant.light}</dd>
      </dl>
      <button onClick={() => plant.water()}>
        I gave it water
      </button>
`
const versions: ArtifactVersion[] = [
  { id: 'a', note: 'A name and one line', code: card('{plant.name}', '') },
  { id: 'b', note: 'With a button', code: card('{plant.name}', later) },
]
const third = card('{plant.name}, {plant.room}', later)

function PlantCard({ version }: { version: string | undefined }) {
  const [given, setGiven] = useState(false)
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <strong>{version === 'a' || version === 'b' ? 'Monstera' : 'Monstera, kitchen'}</strong>
      <span>{given ? 'It has enough' : 'Water it today'}</span>
      {version === 'a' ? null : (
        <>
          <span style={{ color: 'var(--dz-quiet)' }}>
            Last water 9 days ago, light from the east
          </span>
          <div>
            <Button variant="quiet" onClick={() => setGiven(true)}>
              I gave it water
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function Breaks(): never {
  throw new Error('plant is not defined')
}

function ArtifactFrameDemo() {
  const [length, setLength] = useState(0)
  const [breaks, setBreaks] = useState(false)
  const state: ArtifactState = length > 0 && length < third.length ? 'streaming' : 'done'
  useEffect(() => {
    if (state !== 'streaming') return
    const timer = setTimeout(() => setLength((n) => n + 14), 60)
    return () => clearTimeout(timer)
  })
  const all =
    length > 0
      ? [...versions, { id: 'c', note: 'With the room', code: third.slice(0, length) }]
      : versions.map((one) => (breaks && one.id === 'b' ? { ...one, code: 'plant.name' } : one))
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <ArtifactFrame
        title="Plant card"
        versions={all}
        language="tsx"
        state={state}
        href="https://plants.example/card"
        onClose={() => {}}
        height={420}
      >
        {(version) =>
          version?.code === 'plant.name' ? <Breaks /> : <PlantCard version={version?.id} />
        }
      </ArtifactFrame>
      <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
        <Button variant="quiet" onClick={() => setLength(1)}>
          write version 3
        </Button>
        <Button variant="quiet" onClick={() => setBreaks(!breaks)}>
          {breaks ? 'repair it' : 'break it'}
        </Button>
      </div>
      <ArtifactFrame
        title="A letter to the garden club about the dates of the summer market"
        state="failed"
        error="The connection was lost"
        onRetry={() => {}}
        height={240}
      >
        <p style={{ margin: 0 }}>Dear all, the market is on the second Saturday of June, and we</p>
      </ArtifactFrame>
    </div>
  )
}

export default {
  title: 'ArtifactFrame',
  order: 105.8,
  wide: true,
  note: 'A made thing beside the chat. See it, read its code, and go back to any version.',
  code: `<ArtifactFrame title="Plant card" versions={versions} language="tsx" state={state}>
  {(version) => <Preview code={version.code} />}
</ArtifactFrame>`,
  Demo: ArtifactFrameDemo,
} satisfies Demo
