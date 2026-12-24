import type { Demo } from '../../site/demo'
import { type PostLink, PostNav } from '.'

const related: PostLink[] = [
  { title: 'Four ways to lose a write', href: '#lose-a-write', readingTime: 6 },
  {
    title: 'What a lighthouse log taught me about queues, and what it did not',
    href: '#lighthouse',
    readingTime: 11,
  },
  { title: 'Reading a paper with a pencil', href: '#pencil' },
]

export default {
  title: 'PostNav',
  order: 133.1,
  wide: true,
  note: 'Where to go from the end of a post. Point at a way on, and its wire runs there.',
  code: '<PostNav previous={{ title, href }} next={{ title, href }} related={posts} />',
  Demo: () => (
    <div style={{ display: 'grid', gap: 64, width: '100%', maxWidth: '44rem' }}>
      <PostNav
        headingLevel={3}
        previous={{ title: 'Write it down before you do it', href: '#write-ahead' }}
        next={{
          title: 'A queue is a promise about order, and most people only wanted the promise',
          href: '#queues',
        }}
        related={related}
      />
      <PostNav
        label="More posts, from the first one"
        next={{ title: 'The first post has only one way on', href: '#second' }}
      />
    </div>
  ),
} satisfies Demo
