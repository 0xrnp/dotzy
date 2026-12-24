import type { Demo } from '../../site/demo'
import { type Post, PostList } from '.'

const posts: Post[] = [
  {
    title: 'What a torn write looks like',
    href: '#torn-write',
    date: '2026-11-02',
    summary: 'Four photographs of the same page of a file, each cut off at another byte.',
    tags: ['storage'],
    readingTime: 7,
    series: { name: 'Power cuts', part: 2, of: 4 },
  },
  {
    title: 'Write it down before you do it',
    href: '#write-ahead',
    date: '2026-09-14',
    summary: 'The one rule behind every database that survives a crash.',
    tags: ['storage', 'basics'],
    readingTime: 12,
    series: { name: 'Power cuts', part: 1, of: 4 },
  },
  {
    title: 'A queue is a promise about order, and most people only wanted the promise',
    href: '#queues',
    date: '2025-12-30',
    tags: ['queues'],
    readingTime: 5,
  },
  {
    title: 'Naming things after birds',
    href: '#birds',
    date: '2025-03-08',
    summary: 'Three years of service names, and what I would call them now.',
    tags: ['teams'],
  },
]

export default {
  title: 'PostList',
  order: 133,
  wide: true,
  note: 'Grouped by year, found by any word. Without scripts it is a list of plain links.',
  code: '<PostList searchable posts={[{ title: "…", href: "/torn-write", date: "2026-11-02", readingTime: 7 }]} />',
  Demo: () => (
    <div style={{ display: 'grid', gap: 48, width: '100%' }}>
      <PostList posts={posts} searchable />
      <PostList posts={[]} />
    </div>
  ),
} satisfies Demo
