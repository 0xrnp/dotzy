import type { ActivityDay } from '../../src/activity'
import type { Role } from '../../src/experience'
import type { Post } from '../../src/post-list'
import type { Project } from '../../src/project'
import type { SitePage } from '../../src/site-frame'

// Everybody and everything in this file is invented.

export const projects: Project[] = [
  {
    title: 'Candlestub',
    summary: 'A small write ahead log that is still right after the power goes out.',
    details: (
      <p>
        Every change is on disk before anyone is told it happened. Changes that arrive together
        share one trip to the disk, so a busy minute is no slower than a quiet one.
      </p>
    ),
    year: 2026,
    status: 'in use',
    tags: ['storage', 'rust'],
    href: '#candlestub',
    repo: '#candlestub-source',
    facts: [
      { label: 'Size', value: '1,900 lines of Rust' },
      { label: 'Tested with', value: '40,000 pretend power cuts' },
    ],
  },
  {
    title: 'Pigeonhole',
    summary: 'A queue that remembers who has read what.',
    details: (
      <p>
        Readers keep their own place, so a slow one holds nobody else up. It began as nine cron jobs
        that had stopped speaking to each other.
      </p>
    ),
    year: 2025,
    status: 'in use',
    tags: ['queues', 'go'],
    repo: '#pigeonhole-source',
    facts: [{ label: 'Slowest reader', value: '9 days behind, still welcome' }],
  },
  {
    title: 'Slowglass',
    summary: 'Plays yesterday’s traffic against today’s code.',
    details: (
      <p>
        It records requests at the edge and replays them at a new build, in order and at the old
        speed. Then it lists every answer that changed.
      </p>
    ),
    year: 2024,
    tags: ['testing', 'go'],
    href: '#slowglass',
    repo: '#slowglass-source',
  },
  {
    title: 'Halfpint',
    summary: 'A SQL engine in 3,000 lines, to find out what the other million are for.',
    details: <p>It can join two tables and it knows when to give up. The notes are longer.</p>,
    year: 2023,
    status: 'finished',
    tags: ['storage', 'rust'],
    repo: '#halfpint-source',
  },
  {
    title: 'One Garden',
    summary: 'A weather forecast for exactly one garden.',
    details: <p>Right two days out of three. The garden has since been paved.</p>,
    year: 2021,
    status: 'retired',
    tags: ['hardware'],
    repo: '#one-garden-source',
  },
]

const cuts = (part: number) => ({ name: 'Power cuts', part, of: 4 })

export const posts: Post[] = [
  {
    title: 'The disk said yes',
    href: '#the-disk-said-yes',
    date: '2026-11-30',
    summary: 'What a drive means when it says your data is safe, and what it leaves out.',
    tags: ['storage'],
    readingTime: 9,
    series: cuts(3),
  },
  {
    title: 'What a torn write looks like',
    href: '#torn-write',
    date: '2026-11-02',
    summary: 'The same page of a file, cut off at four different bytes.',
    tags: ['storage'],
    readingTime: 7,
    series: cuts(2),
  },
  {
    title: 'Write it down before you do it',
    href: '#write-it-down',
    date: '2026-09-14',
    summary: 'The one rule behind every database that survives a crash.',
    tags: ['storage'],
    readingTime: 12,
    series: cuts(1),
  },
  {
    title: 'The rules I give to machines',
    href: '#rules-for-machines',
    date: '2026-05-19',
    summary: 'Eleven lines I keep in a file for the tools that write code with me.',
    tags: ['working with AI'],
    readingTime: 6,
  },
  {
    title: 'A queue is a promise about order',
    href: '#queues',
    date: '2025-10-08',
    summary: 'Most people only wanted the promise.',
    tags: ['queues'],
    readingTime: 5,
  },
  {
    title: 'Reading an old paper on a slow train',
    href: '#old-paper',
    date: '2025-03-08',
    summary: 'Notes on clocks, taken where there was no signal.',
    tags: ['papers'],
    readingTime: 14,
  },
  {
    title: 'The week I deleted staging',
    href: '#deleted-staging',
    date: '2024-12-12',
    summary: 'A short account, with times.',
    tags: ['mistakes'],
    readingTime: 4,
  },
]

export const roles: Role[] = [
  {
    title: 'Storage engineer',
    org: 'The Cardboard Bank',
    place: 'Third drawer down',
    start: '2024-03',
    did: [
      'Moved every account from nightly files to a log that can be read again from the start.',
      'Wrote the drill in which we pull the plug on a Friday afternoon.',
    ],
    outcome:
      'Closing the books went from two days to eleven minutes. The drill has found nine bugs and one mouse.',
  },
  {
    title: 'Evening teacher',
    org: 'Moth and Ladder School',
    start: '2023-09',
    end: '2025-06',
    summary: 'Forty adults, from their first loop to reading a stack trace without fear.',
    outcome: 'Two of them now review my code.',
  },
  {
    title: 'Backend engineer',
    org: 'Department of Small Weather',
    start: '2020-01',
    end: '2024-03',
    did: [
      'Kept the drizzle service up through two floods.',
      'Replaced nine cron jobs with one queue, which later became Pigeonhole.',
    ],
    outcome: 'Nobody was woken at night in the last two years.',
  },
]

const LAST = Date.UTC(2026, 11, 20)

/** Looks random and is the same on every visit: more on weekdays, nothing on holiday in August. */
export const notes: ActivityDay[] = Array.from({ length: 365 }, (_, i) => {
  const day = new Date(LAST - i * 86_400_000)
  const noise = Math.abs(Math.sin((i + 3) * 78.233) * 43758.5453) % 1
  const quiet = day.getUTCDay() % 6 === 0 ? 0.8 : 0.45 + 0.2 * Math.sin(i / 26)
  const away = day.getUTCMonth() === 7 && day.getUTCDate() > 5 && day.getUTCDate() < 24
  const count = away || noise < quiet ? 0 : Math.ceil((noise - quiet) * 9)
  return { date: day.toISOString().slice(0, 10), count }
})

export const sections = [
  { label: 'Work', href: '#work' },
  { label: 'Writing', href: '#writing' },
  { label: 'Notebook', href: '#notebook' },
  { label: 'Experience', href: '#experience' },
]

export const pages: SitePage[] = [
  ...sections.map(({ label, href }) => ({ title: label, href, group: 'On this page' })),
  ...projects.map(({ title, repo, tags }) => ({
    title,
    href: repo ?? '#work',
    group: 'Work',
    keywords: tags,
  })),
]
