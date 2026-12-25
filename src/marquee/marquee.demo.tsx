import type { Demo } from '../../site/demo'
import { Avatar } from '../avatar'
import { Marquee } from '.'

const places = [
  'Lisbon Loop',
  'Paper Trail',
  'Nightjar Radio',
  'Ovenbird',
  'The Slow Map',
  'Tin Whistle',
  'Harbour Notes',
]

const said = [
  { name: 'Mira Okonjo', text: 'I found the slow query before my tea was cold.' },
  { name: 'Teo Lindqvist', text: 'The first dashboard my mother could read.' },
  { name: 'Asha Verma', text: 'We print it and put it on the wall.' },
  { name: 'Jonas Abel', text: 'It is quiet until something matters, and then it is not.' },
]

function MarqueeDemo() {
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', minWidth: 0 }}>
      <Marquee label="Read by the people of">
        {places.map((place) => (
          <a
            key={place}
            href={`#${place.toLowerCase().replaceAll(' ', '-')}`}
            style={{ color: 'inherit' }}
          >
            {place}
          </a>
        ))}
      </Marquee>
      <Marquee label="What people say" reverse speed={28} gap={32}>
        {said.map(({ name, text }) => (
          <figure
            key={name}
            style={{ display: 'flex', gap: 12, alignItems: 'center', width: 300, margin: 0 }}
          >
            <span aria-hidden="true">
              <Avatar name={name} />
            </span>
            <div>
              <blockquote style={{ margin: 0 }}>{text}</blockquote>
              <figcaption style={{ color: 'var(--dz-quiet)', fontSize: '0.875em' }}>
                {name}
              </figcaption>
            </div>
          </figure>
        ))}
      </Marquee>
      <Marquee
        label="Departures"
        orientation="vertical"
        speed={18}
        gap={12}
        style={{ height: 132 }}
      >
        <span>07:10 Porto, platform 4</span>
        <span>07:25 Sintra, platform 1</span>
        <span>07:40 Évora, platform 6, a coach takes you the last part of the way</span>
        <span>08:05 Faro, platform 2</span>
      </Marquee>
    </div>
  )
}

export default {
  title: 'Marquee',
  order: 81.7,
  wide: true,
  note: 'Runs past without a seam, however few there are. Point at it, focus something in it, or press the button and it stands still, and then you can scroll it.',
  code: '<Marquee label="Works with">{logos}</Marquee>',
  Demo: MarqueeDemo,
} satisfies Demo
