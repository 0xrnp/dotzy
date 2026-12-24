import type { Demo } from '../../site/demo'
import { Contents } from '../article'
import { Prose } from '../prose'
import { Heading } from '.'

function HeadingDemo() {
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <Contents contentId="heading-demo" levels={[3, 4]} label="In this note" />
      <Prose id="heading-demo">
        <Heading level={3}>Leases</Heading>
        <p>A lease is a lock that lets go by itself, so nobody has to be there to open it.</p>
        <Heading level={4}>An example</Heading>
        <p>A worker takes a job for thirty seconds and asks for more time while it works.</p>
        <Heading level={3}>
          What happens to <code>renew()</code> when the clocks of two machines do not agree
        </Heading>
        <p>
          The one that is slow believes it still has the lease. The other one has already moved on.
        </p>
        <Heading level={4}>An example</Heading>
        <p>The same words twice. The second gets a link of its own.</p>
      </Prose>
    </div>
  )
}

export default {
  title: 'Heading',
  order: 121.1,
  note: 'Point at one, or tab to it. The sign copies the link to that part, and Contents finds them all.',
  code: '<Heading level={2}>Leases</Heading>',
  Demo: HeadingDemo,
} satisfies Demo
