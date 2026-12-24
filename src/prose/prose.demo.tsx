import type { Demo } from '../../site/demo'
import { Prose } from '.'

const picture = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="120"><path fill="none" stroke="#888" stroke-width="3" d="M0 60h420m60 0h420"/></svg>',
)}`

function ProseDemo() {
  return (
    <Prose>
      <h2>How we ship</h2>
      <p>
        Every change goes through <a href="#review">review</a>, then runs <code>pnpm check</code>{' '}
        before it is merged. Reading long text in a mono face is tiring, so prose has its own voice.
      </p>
      <h3>Before you merge</h3>
      <ul>
        <li>Tests pass.</li>
        <li>
          Someone else has read it.
          <ol>
            <li>For a risky change, two people.</li>
          </ol>
        </li>
      </ul>
      <blockquote>
        <p>If it is not written down, it did not happen.</p>
      </blockquote>
      <pre>
        <code>
          {'git switch -c fix/retry\ngit push --set-upstream origin fix/retry --force-with-lease'}
        </code>
      </pre>
      <table>
        <thead>
          <tr>
            <th>stage</th>
            <th>who</th>
            <th>how long it usually takes</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>review</td>
            <td>a teammate</td>
            <td>a few hours</td>
          </tr>
          <tr>
            <td>release</td>
            <td>the pipeline</td>
            <td>ten minutes</td>
          </tr>
        </tbody>
      </table>
      <hr />
      <img src={picture} alt="A broken line" />
    </Prose>
  )
}

export default {
  title: 'Prose',
  order: 81,
  wide: true,
  note: 'Plain HTML from Markdown, set for reading.',
  code: '<Prose dangerouslySetInnerHTML={{ __html: sanitisedHtml }} />',
  Demo: ProseDemo,
} satisfies Demo
