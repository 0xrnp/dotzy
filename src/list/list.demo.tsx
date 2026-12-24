import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Status } from '../status'
import { List } from '.'

function ListDemo() {
  const [picked, setPicked] = useState('nothing yet')
  return (
    <div style={{ display: 'grid', gap: 16, width: '100%' }}>
      <List
        aria-label="services"
        items={[
          {
            id: 'docs',
            title: 'Read the docs',
            description: 'A link: the whole row follows it.',
            href: '#docs',
          },
          {
            id: 'search',
            title: 'search',
            description: 'A button row with its own action on the side.',
            onPress: () => setPicked('search'),
            trailing: (
              <Button variant="quiet" onClick={() => setPicked('restart')}>
                restart
              </Button>
            ),
          },
          {
            id: 'long',
            title: 'image-resizer-with-a-much-longer-name-than-fits-on-one-line-of-a-phone',
            trailing: <Status signal="strained">slow</Status>,
          },
        ]}
      />
      <span>picked: {picked}</span>
      <List items={[]} emptyText="no services yet" />
    </div>
  )
}

export default {
  title: 'List',
  order: 77,
  note: 'Rows that can be links or buttons, with room on both sides.',
  code: '<List items={[{ id: "a", title: "search", onPress: open }]} />',
  Demo: ListDemo,
} satisfies Demo
