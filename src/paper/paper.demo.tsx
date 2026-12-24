import type { Demo } from '../../site/demo'
import { PaperBreakdown, type PaperClaim } from '.'

const claims: PaperClaim[] = [
  {
    claim:
      'Sharing one sync between waiting commits raises throughput without weakening durability.',
    evidence:
      'A made up benchmark with 64 writers: more commits per second, and no confirmed write lost in the crash tests.',
    confidence: 'strong',
    myNote:
      'The argument holds by itself: nothing is confirmed until the shared sync has returned. The size of the gain depends on the disk.',
  },
  {
    claim: 'A fixed wait of 2 ms before syncing is a good default.',
    evidence: 'One disk and one workload, both invented for this example.',
    confidence: 'weak',
    myNote: 'With one writer the wait is pure delay. I would not copy the number.',
  },
  {
    claim: 'Recovery time is unaffected.',
    evidence: 'Recovery was timed, but only on logs smaller than memory.',
    confidence: 'mixed',
  },
]

function PaperDemo() {
  return (
    <div style={{ display: 'grid', gap: 32, width: '100%', minWidth: 0 }}>
      <PaperBreakdown
        notice="This paper is made up, to show the layout. Its authors and results are not real."
        headingLevel={3}
        paper={{
          title: 'Grouped syncs for a small key value store',
          authors: ['A. Example', 'B. Placeholder'],
          year: 2025,
          venue: 'Made Up Workshop',
        }}
        inOneSentence="Make commits queue for a moment so that many of them pay for one sync."
        claims={claims}
        doesNotShow={[
          'What happens on a network disk.',
          'The slowest requests, only the average ones.',
        ]}
        wouldTry={['No fixed wait: sync at once, and let the next batch gather while it runs.']}
      />
      <PaperBreakdown headingLevel={3} paper={{ title: 'A paper not yet read' }} claims={[]} />
    </div>
  )
}

export default {
  title: 'PaperBreakdown',
  order: 125,
  wide: true,
  note: 'What a paper claims beside what you make of it, never mixed up.',
  code: '<PaperBreakdown paper={paper} claims={[{ claim, evidence, confidence: "weak", myNote }]} />',
  Demo: PaperDemo,
} satisfies Demo
