import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Prose } from '../prose'
import { type AnswerSource, SourceMark, Sources } from '.'

// Invented sites and pages, on a name that is kept free for examples.
const sources: AnswerSource[] = [
  {
    id: 'guide',
    title: 'Growing tomatoes on a balcony',
    url: 'https://garden.example/tomatoes',
    excerpt: 'Water in the morning, at the root, until it runs out of the pot.',
  },
  {
    id: 'soil',
    title: 'What a pot does to the soil in it',
    url: 'https://soil.example/pots',
    excerpt: 'A pot of 20 litres dries out four times as fast as a bed.',
  },
  {
    id: 'split',
    title: 'Why the skin splits: a long look at tomatoes that got too much water after too little',
    url: 'https://notes.example/split-skin',
  },
  { id: 'talk', title: 'A talk with three balcony gardeners', site: 'Radio Example' },
  { id: 'rain', title: 'Rain and roofs', url: 'https://garden.example/rain' },
  { id: 'feed', title: 'Feeding, week by week', url: 'https://soil.example/feeding' },
  { id: 'book', title: 'Notes from a small roof', site: 'a book, page 41' },
]

const text =
  'Water them every morning, slowly, until it runs out of the pot. {guide} A pot dries out much faster than a bed, so on hot days they need it twice. {soil} Try not to let them go dry in between: when a lot of water follows a dry spell, the skin splits. {split} {talk} Start to feed them when the first fruit shows. {feed}'

function SourcesDemo() {
  const [length, setLength] = useState(text.length)
  const streaming = length < text.length
  useEffect(() => {
    if (!streaming) return
    const timer = setInterval(() => setLength((n) => n + 3), 30)
    return () => clearInterval(timer)
  }, [streaming])
  // The sources come a little later than the words that lean on them, as they often do.
  const known = streaming ? Math.floor((length / text.length) * 5) : sources.length

  return (
    <div style={{ width: '100%', minWidth: 0, maxWidth: '42rem' }}>
      <Sources sources={sources.slice(0, known)} state={streaming ? 'streaming' : 'done'}>
        <Prose>
          {text
            .slice(0, length)
            .replace(/ ?\{\w*$/, '')
            .split(/[{}]/)
            .map((part, i) =>
              // biome-ignore lint/suspicious/noArrayIndexKey: the parts only grow at the end
              i % 2 === 0 ? part : <SourceMark key={i} id={part} />,
            )}
        </Prose>
      </Sources>
      <div style={{ marginTop: 20 }}>
        <Button variant="quiet" onClick={() => setLength(0)}>
          ask again
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'Sources, SourceMark',
  order: 105.2,
  wide: true,
  note: 'Numbers in an answer that show where it is from. Point at one, or come with Tab.',
  code: '<Sources sources={sources}>Water them slowly. <SourceMark id="guide" /></Sources>',
  Demo: SourcesDemo,
} satisfies Demo
