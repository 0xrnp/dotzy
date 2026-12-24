import { createElement, type ReactNode } from 'react'
import type { Demo } from '../../site/demo'
import { Equation, Figure } from '.'

const log = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="140" font-family="monospace" font-size="20" fill="#888"><path fill="none" stroke="#888" stroke-width="2" d="M20 30h240v60H20zM260 30h240v60H260zM500 30h240v60H500z"/><path fill="none" stroke="#888" stroke-width="2" stroke-dasharray="6 6" d="M740 30h140v60H740z"/><text x="80" y="67">acct=100</text><text x="325" y="67">acct=90</text><text x="575" y="67">acct=75</text><text x="765" y="67">torn</text><text x="20" y="125">whole records are replayed, the torn one is cut</text></svg>',
)}`

// React has no types for MathML elements. MDX and plain JavaScript can write them as tags.
const m = (tag: string, ...children: ReactNode[]) => createElement(tag, null, ...children)
const mi = (text: string) => m('mi', text)
const mo = (text: string) => m('mo', text)
// Brackets that keep their own height, not that of the tallest thing inside.
const bracket = (text: string) => createElement('mo', { stretchy: 'false' }, text)
const mtext = (text: string) => m('mtext', text)
const math = (...children: ReactNode[]) => createElement('math', { display: 'block' }, ...children)

function FigureDemo() {
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', minWidth: 0, maxWidth: '44rem' }}>
      <Figure number={2} zoom caption="A log with three whole records and a torn fourth.">
        <img src={log} alt="Three complete log records followed by half of a fourth" />
      </Figure>
      <Equation
        number={1}
        text="Commits per second are at most the batch size b divided by the time of one sync."
      >
        {math(
          mtext('commits per second'),
          mo('≤'),
          m('mfrac', mi('b'), m('msub', mi('t'), mtext('sync'))),
        )}
      </Equation>
      <Equation text="The time of recovery is the sum, over every record since the checkpoint, of the time to read it and the time to apply it.">
        {math(
          m('msub', mi('t'), mtext('recovery')),
          mo('='),
          m(
            'munderover',
            mo('∑'),
            m('mrow', mi('r'), mo('='), mtext('checkpoint')),
            mtext('end of log'),
          ),
          bracket('('),
          m('msub', mi('t'), mtext('read')),
          bracket('('),
          mi('r'),
          bracket(')'),
          mo('+'),
          m('msub', mi('t'), mtext('apply')),
          bracket('('),
          mi('r'),
          bracket(')'),
          bracket(')'),
        )}
      </Equation>
    </div>
  )
}

export default {
  title: 'Figure, Equation',
  order: 124,
  wide: true,
  note: 'Numbered figures with zoom, and equations with a reading in plain words.',
  code: '<Figure caption="…" zoom><img … /></Figure> <Equation text="a over b">{mathml}</Equation>',
  Demo: FigureDemo,
} satisfies Demo
