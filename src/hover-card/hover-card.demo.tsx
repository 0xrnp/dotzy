import type { Demo } from '../../site/demo'
import { HoverCard } from '.'

function HoverCardDemo() {
  return (
    <>
      <p>
        Owned by{' '}
        <HoverCard trigger={<a href="#payments-team">the payments team</a>}>
          <p>
            <strong>Payments team</strong>
          </p>
          <p>Six services, one on call. Last incident twelve days ago.</p>
        </HoverCard>
      </p>
      <p>
        See{' '}
        <HoverCard side="top" trigger={<a href="#long">a long reference</a>}>
          <p>payments-reconciliation-worker-ap-south-1-canary-deployment-with-a-very-long-name</p>
        </HoverCard>
      </p>
    </>
  )
}

export default {
  title: 'HoverCard',
  order: 29,
  note: 'A preview of a link. Everything in it is also where the link goes.',
  code: '<HoverCard trigger={<a href="/team">team</a>}>…</HoverCard>',
  Demo: HoverCardDemo,
} satisfies Demo
