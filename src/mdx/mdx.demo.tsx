import type { Demo } from '../../site/demo'
import { Article } from '../article'
import { scene } from '../gallery/scene'
import { mdxComponents as md } from '.'

const hills = scene({
  ...{ width: 1200, height: 560, sun: [0.35, 0.34], seed: 3.9 },
  ...{ sky: '#10131f', light: '#f1e3c4', land: '#7f8fc7' },
})
const code = `export async function hold(lease: Lease, work: Promise<unknown>) {
  const timer = setInterval(() => lease.renew(30_000), 10_000)
  await work.finally(() => clearInterval(timer))
}
`

/** What an MDX compiler or `react-markdown` makes of a post, written out by hand. */
const Post = () => (
  <>
    <md.p>
      A lease is a lock that lets go by itself. This is what I learned from{' '}
      <md.a href="#mdx">one</md.a> that let go too early, on a machine that calls{' '}
      <md.code>renew()</md.code> late.
    </md.p>
    <md.p>
      <md.img
        src={hills}
        width={1200}
        height={560}
        alt="A moon over dotted hills"
        title="The night on which two workers had the same job."
      />
    </md.p>
    <md.h3>Ask for more time</md.h3>
    <md.pre>
      <md.code className="language-ts" data-title="src/hold.ts" data-lines="2">
        {code}
      </md.code>
    </md.pre>
    <md.ul>
      <md.li>Ask long before the end. A third of the time is a good start.</md.li>
      <md.li>
        Stop when the answer is no. Press <md.kbd>Ctrl+C</md.kbd> and see what is left behind.
      </md.li>
    </md.ul>
    <md.blockquote>
      <md.p>A lock says that you may. A lease says until when.</md.p>
    </md.blockquote>
    <md.h3>What it cost</md.h3>
    <md.table>
      <thead>
        <tr>
          <th>renews every</th>
          <th>lost in a week</th>
          <th>questions to the server</th>
          <th>what it felt like</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>25 seconds</td>
          <td>41</td>
          <td>24,192</td>
          <td>a pager with a bad mood</td>
        </tr>
        <tr>
          <td>10 seconds</td>
          <td>0</td>
          <td>60,480</td>
          <td>quiet</td>
        </tr>
      </tbody>
    </md.table>
    <md.hr />
    <md.p>Next week: what to do when the server is the one that is late.</md.p>
  </>
)

export default {
  title: 'mdxComponents',
  order: 122.6,
  wide: true,
  note: 'One line, and a post in MDX or Markdown is made of these components. It needs no MDX package.',
  code: '<Article title="…"><Post components={mdxComponents} /></Article>',
  Demo: () => (
    <Article headingLevel={3} title="The lease that let go too early" date="2026-12-12">
      <Post />
    </Article>
  ),
} satisfies Demo
