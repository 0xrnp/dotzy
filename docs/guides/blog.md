---

title: A blog
description: Posts with a list, code, side notes and quizzes.
order: 5
---

# A blog

## The list of posts

```tsx
import { type Post, PostList } from '@0xrnp/dotzy'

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
import { Article, Callout, CodeBlock, Heading, Quiz, ReadingProgress, SideNote } from '@0xrnp/dotzy'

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
        <CodeBlock code={code} language="ts" filename="queue.ts" />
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

`language` alone colours the code, with a small highlighter that comes with the
library. To use your own, give `highlight` a function that returns tokens.

## Markdown and MDX

`Markdown` draws a post from its text, with tables, tasks, footnotes, notes such as
`> [!TIP]`, and code with a title and marked lines (`ts title="queue.ts" {2,4-6}`
after the fence). Take off the lines between `---` at the start of a file first.
Only pictures of your own site load, unless you say `images="all"`. For text that
readers write, see what the [guide for agents](agents.md#an-answer-in-markdown) says
about `images` and `idPrefix`.

```tsx
import { Article, Markdown } from '@0xrnp/dotzy'

export function Post({ title, text }: { title: string; text: string }) {
  return (
    <Article title={title} contents>
      <Markdown images="all">{text}</Markdown>
    </Article>
  )
}
```

For formulas, `renderMath` gets the TeX of each one and returns what KaTeX or Temml
makes of it. Without it the source is shown as code.

`mdxComponents` makes a post in MDX out of the same components:
`<Content components={mdxComponents} />`. It needs no MDX package of its own.
For HTML from another tool, use `Prose`.

```tsx
import { Prose } from '@0xrnp/dotzy'

export function Rendered({ html }: { html: string }) {
  // Only HTML that you made or cleaned yourself.
  return <Prose dangerouslySetInnerHTML={{ __html: html }} />
}
```

## After the post

```tsx
import { PostNav, ShareLinks } from '@0xrnp/dotzy'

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
