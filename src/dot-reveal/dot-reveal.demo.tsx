import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Card } from '../card'
import { Switch } from '../switch'
import { DotReveal } from '.'

/** A bay in the evening, drawn here so that the example needs no file. */
const picture = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 420"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#233a63"/><stop offset=".55" stop-color="#c9727c"/><stop offset=".8" stop-color="#f4b860"/></linearGradient></defs><rect width="640" height="420" fill="url(#s)"/><circle cx="430" cy="236" r="46" fill="#ffe2a0"/><path d="M0 250l90-70 70 50 100-110 120 130 90-60 170 90v140H0z" fill="#4b3a63"/><path d="M0 300l130-50 120 40 150-60 240 80v110H0z" fill="#2c2647"/><path d="M0 330h640v90H0z" fill="#17304f"/><path d="M380 344h100M400 362h60M412 380h36" stroke="#ffe2a0" stroke-width="6" stroke-linecap="round"/></svg>`,
)}`

function DotRevealDemo() {
  // Not said until the switch is used, so that they appear when they come into view.
  const [shown, setShown] = useState<boolean>()
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 40, width: '100%' }}>
      <DotReveal shown={shown}>
        <h3
          style={{
            margin: 0,
            fontSize: 'clamp(38px, 7.4vw, 96px)',
            lineHeight: 1.02,
            textWrap: 'balance',
          }}
        >
          Letters from a lighthouse
        </h3>
        <p style={{ maxWidth: '38em', margin: '20px 0 0', color: 'var(--dz-quiet)' }}>
          Two winters on a rock with one lamp, four hundred books and a cat that does not like the
          sea. A new letter comes on the first of every month.
        </p>
      </DotReveal>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
          alignItems: 'center',
          gap: 32,
        }}
      >
        <DotReveal shown={shown} delay={0.25}>
          <img
            src={picture}
            alt="A bay in the evening, with the sun going down behind the hills"
            style={{ display: 'block', width: '100%' }}
          />
        </DotReveal>
        <DotReveal shown={shown} delay={0.5}>
          <Card
            title="The lamp went out"
            description="Letter 14, and the longest night of the year"
            footer={<Button variant="quiet">Read the letter</Button>}
          >
            I climbed the stairs with a candle and counted them for the first time. There are more
            than they told me.
          </Card>
        </DotReveal>
      </div>
      <Switch checked={shown ?? true} onCheckedChange={setShown}>
        shown
      </Switch>
    </div>
  )
}

export default {
  title: 'DotReveal',
  order: 141.7,
  wide: true,
  note: 'Words, a picture or a card appear out of dots when they come into view, or whenever you say. They are there for search and screen readers from the start.',
  code: '<DotReveal>\n  <h2>Letters from a lighthouse</h2>\n</DotReveal>',
  Demo: DotRevealDemo,
} satisfies Demo
