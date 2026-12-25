import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { type ParticlePattern, Particles } from '.'

const pieces: { pattern: ParticlePattern; title: string; text: string }[] = [
  {
    pattern: 'stars',
    title: 'The night bus to the hill',
    text: 'Leaves at ten, on clear nights only. Bring a coat, we bring the telescope.',
  },
  {
    pattern: 'snow',
    title: 'The hut is open until March',
    text: 'Soup at noon, eleven beds, and a stove that somebody keeps awake.',
  },
  {
    pattern: 'flow',
    title: 'Where the river is going',
    text: 'Levels from forty gauges, every ten minutes, for people who live beside it.',
  },
]

function ParticlesDemo() {
  const [asked, setAsked] = useState(0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, width: '100%' }}>
      <Particles style={{ padding: 'clamp(56px, 11vw, 150px) clamp(20px, 6vw, 72px)' }}>
        <h3
          style={{
            maxWidth: '12em',
            margin: 0,
            fontSize: 'clamp(30px, 5vw, 60px)',
            lineHeight: 1.1,
            textWrap: 'balance',
          }}
        >
          Letters that find another way
        </h3>
        <p style={{ maxWidth: '32em', margin: '18px 0 30px', color: 'var(--dz-quiet)' }}>
          Mail for islands and mountain villages. When a cable breaks, your letter goes from house
          to house until it is there.
        </p>
        <Button onClick={() => setAsked((n) => n + 1)}>
          {asked === 0 ? 'Join your village' : `Asked ${asked} ${asked === 1 ? 'time' : 'times'}`}
        </Button>
      </Particles>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
          gap: 24,
        }}
      >
        {pieces.map(({ pattern, title, text }) => (
          <Particles
            key={pattern}
            pattern={pattern}
            style={{
              display: 'grid',
              alignContent: 'end',
              minHeight: 320,
              padding: 'clamp(20px, 3vw, 32px)',
            }}
          >
            <h4 style={{ margin: 0, fontSize: 22 }}>{title}</h4>
            <p style={{ maxWidth: '26em', margin: '8px 0 0', color: 'var(--dz-quiet)' }}>{text}</p>
          </Particles>
        ))}
      </div>
    </div>
  )
}

export default {
  title: 'Particles',
  order: 143.2,
  wide: true,
  note: 'Dots that move behind a page: a net with lights running through it, stars, snow or a stream. They answer the pointer and a press, and step back behind words.',
  code: '<Particles pattern="net"><h1>Letters that find another way</h1></Particles>',
  Demo: ParticlesDemo,
} satisfies Demo
