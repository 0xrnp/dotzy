import type { Demo } from '../../site/demo'
import { Quote, type QuotedPerson, Quotes } from '.'

const quotes: QuotedPerson[] = [
  {
    quote: 'We put the wire graph on a screen in the hall. People stopped asking us if it was up.',
    name: 'Ottilie Brandvoll',
    role: 'Runs the signal desk at Tarn & Daughters',
    href: '#porto',
    where: 'a talk in Porto',
  },
  {
    quote:
      'I read the code of a button before I use it. This one was forty lines I could follow, and one that made me smile. We moved the whole back office to it over a winter, a screen at a time, and nobody noticed until the forms stopped losing what they had typed.',
    name: 'Bartholomea Quillfeather-Ostrander',
    role: 'Keeps old software alive',
    href: '#letter',
  },
  { quote: 'It looks like the notebook I wish I kept.', name: 'Teo Marrow' },
]

export default {
  title: 'Quote and Quotes',
  order: 136.2,
  wide: true,
  note: 'One in the middle of a text, and many with who said them, what they do and where to read it.',
  code: `<Quote source="The keeper's handbook, 1911" href="/handbook">A line that says nothing happened is proof.</Quote>
<Quotes quotes={[{ quote, name, role, href, where: "a talk in Porto" }]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 56, width: '100%', minWidth: 0 }}>
      <Quote source="The keeper's handbook, 1911" href="#handbook" style={{ maxWidth: '40rem' }}>
        A line that says nothing happened is proof that someone was there to see nothing happen.
      </Quote>
      <Quotes quotes={quotes} aria-label="What people say" />
    </div>
  ),
} satisfies Demo
