import type { CSSProperties } from 'react'
import type { Demo } from '../../site/demo'
import { Card } from '../card'
import { Carousel, type CarouselItem } from '.'

const changes = [
  ['Runs fold themselves', 'Finished steps become one line, and open again when you ask.'],
  ['One database for all tests', 'The build is back to two minutes.'],
  ['Invoices show the right day', 'The day is now the one where the customer is.'],
  ['Copy without colours', 'Text copied from a terminal is plain.'],
  ['Dividers take keys', 'Arrow keys, Home and End move them.'],
  ['Nothing moves by itself', 'A carousel waits until it is told.'],
] as const

const items: CarouselItem[] = changes.map(([title, description]) => ({
  id: title,
  content: (
    <Card title={title}>
      <p style={{ minHeight: 60, margin: 0 }}>{description}</p>
    </Card>
  ),
}))
const several = { '--dz-carousel-item': '260px' } as CSSProperties

function CarouselDemo() {
  return (
    <div style={{ display: 'grid', gap: 32, width: '100%', minWidth: 0 }}>
      <Carousel label="What is new" items={items} style={several} />
      <Carousel label="One at a time" items={items.slice(0, 3)} />
    </div>
  )
}

export default {
  title: 'Carousel',
  order: 81.5,
  wide: true,
  note: 'Built on the scrolling the browser already does. It never moves by itself.',
  code: '<Carousel label="What is new" items={items} />',
  Demo: CarouselDemo,
} satisfies Demo
