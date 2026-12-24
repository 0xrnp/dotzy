import type { Demo } from '../../site/demo'
import { Experience, type Role } from '.'

const roles: Role[] = [
  {
    title: 'Keeper of the ledger',
    org: 'The Cardboard Bank',
    place: 'Third drawer down',
    start: '2024-03',
    did: [
      'Moved every balance from paper to a log that can be read again from the start.',
      'Wrote the drill in which we pull the plug on a Friday.',
    ],
    outcome: 'Closing the books went from two days to eleven minutes, and nobody counts twice.',
  },
  {
    title: 'Evening teacher',
    org: 'Moth and Ladder School',
    start: '2023-09',
    end: '2025-06',
    summary: 'Taught forty adults to read a stack trace without fear.',
  },
  {
    title: 'Junior everything',
    org: 'Department of Small Weather',
    start: '2020',
    end: '2024-03',
    did: ['Looked after the drizzle service.'],
  },
]

export default {
  title: 'Experience',
  order: 135,
  note: 'Every bar is on the same scale, so roles at the same time stand one above the other. Prints as a resume.',
  code: '<Experience roles={[{ title: "…", org: "…", start: "2024-03", did: ["…"], outcome: "…" }]} />',
  wide: true,
  Demo: () => <Experience roles={roles} />,
} satisfies Demo
