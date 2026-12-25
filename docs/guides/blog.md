---
title: A blog
description: Posts with a list, code, side notes and quizzes.
order: 5
---

# A blog

## The list of posts

```tsx
import { type Post, PostList } from 'dotwork'

const posts: Post[] = [
  {
    title: 'How a queue saves a slow night',
    href: '/posts/queues',
    date: '2026-11-02',
    summary: 'Workers, limits and dead letters.',
    tags: ['systems'],
    readingTime: 7,
  },
]

export function Writing() {
  return <PostList posts={posts} searchable />
}
```

## One post

`Article` sets the measure, the title, the date and, with `contents`, the list of
headings that follows the reader. `Heading` gives each part a link.

```tsx
import {
  Article,
  Callout,
  CodeBlock,
  Heading,
  highlightCode,
  Quiz,
  ReadingProgress,
  SideNote,
} from 'dotwork'

const code = `const queue: Job[] = []
if (queue.length >= 100) throw new Error('full')`

export function Queues() {
  return (
    <>
      <ReadingProgress />
      <Article
        title="How a queue saves a slow night"
        date="2026-11-02"
        readingTime={7}
        tags={['systems']}
        contents
      >
        <Heading>Why a limit</Heading>
        <p>
          A queue without a limit only moves the failure later.
          <SideNote>Later is usually the middle of the night.</SideNote>
        </p>
        <CodeBlock code={code} language="ts" filename="queue.ts" highlight={highlightCode} />
        <Callout title="Count what waits" signal="strained">
          The age of the oldest job says more than the length.
        </Callout>
        <Heading>Check yourself</Heading>
        <Quiz
          question="The queue is full. What should the producer get?"
          options={[
            { id: 'wait', label: 'silence', explanation: 'It cannot act on silence.' },
            {
              id: 'no',
              label: 'a clear no',
              correct: true,
              explanation: 'It can wait and try again.',
            },
          ]}
        />
      </Article>
    </>
  )
}
```

`highlightCode` is a small highlighter that comes with the library. Give any other
function that returns tokens to use your own.

## Markdown and MDX

`mdxComponents` makes a post in MDX out of these components:
`<Content components={mdxComponents} />`. It needs no MDX package of its own.
For HTML from a Markdown tool, wrap it in `Prose`.

```tsx
import { Prose } from 'dotwork'

export function Rendered({ html }: { html: string }) {
  // Only HTML that you made or cleaned yourself.
  // biome-ignore lint/security/noDangerouslySetInnerHtml: trusted HTML from your own build
  return <Prose dangerouslySetInnerHTML={{ __html: html }} />
}
```

## After the post

```tsx
import { PostNav, ShareLinks } from 'dotwork'

export function After() {
  return (
    <>
      <ShareLinks title="How a queue saves a slow night" />
      <PostNav previous={{ title: 'Caches that lie', href: '/posts/caches' }} />
    </>
  )
}
```

More for writing: `Footnotes` with `FootnoteRef`, `References` with `Cite`,
`Definition`, `Figure`, `Equation`, `StepThrough`, `Compare`, `Reveal`,
`CodeTabs`, `Gallery`, `BeforeAfter`, `LinkCard`, `Quote` and `Subscribe`.
