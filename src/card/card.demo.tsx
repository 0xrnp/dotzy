import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Card } from '.'

function CardDemo() {
  return (
    <>
      <Card
        as="article"
        title="Nightly backup"
        description="Runs at 02:00"
        action={<Button variant="quiet">pause</Button>}
        footer={
          <a href="#backup" style={{ color: 'inherit' }}>
            see the last run
          </a>
        }
      >
        Copies the database to cold storage and keeps thirty days.
      </Card>
      <Card>A card with nothing but its content.</Card>
    </>
  )
}

export default {
  title: 'Card',
  order: 76,
  note: 'Flat, with a line round it. A link inside does the pressing.',
  code: '<Card title="Nightly backup" description="Runs at 02:00">…</Card>',
  Demo: CardDemo,
} satisfies Demo
