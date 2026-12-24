import type { Demo } from '../../site/demo'
import { WireGraph } from '../wire-graph'
import { type Project, ProjectList } from '.'

const drawing = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#8a8a8a"/><path d="M40 140 120 50l50 60 40-30 70 60z" fill="#555"/></svg>',
)}`

const projects: Project[] = [
  {
    title: 'Candlestub',
    summary: 'A small log on disk that is still right after the power goes out.',
    year: 2026,
    status: 'in use',
    tags: ['storage', 'rust'],
    href: '#candlestub',
    repo: '#candlestub-source',
    facts: [
      { label: 'Size', value: '1,900 lines' },
      { label: 'Tested with', value: '40,000 cut cables, all of them pretend' },
    ],
  },
  {
    title: 'Pigeonhole',
    summary: 'A queue that remembers who has read what.',
    year: 2025,
    tags: ['queues', 'go'],
    repo: '#pigeonhole-source',
    details: <p>Readers keep their own place, so a slow one holds nobody else up.</p>,
    facts: [{ label: 'Slowest reader', value: '9 days behind, still welcome' }],
    image: { src: drawing, alt: 'A placeholder drawing of two hills' },
  },
  {
    title: 'The very long name of a project that nobody dared to shorten',
    summary:
      'Its summary is long as well. It goes on over several lines, to show that a row grows and pushes nothing out of place.',
    year: 2023,
    status: 'retired',
    tags: ['storage'],
  },
  { title: 'Lull', summary: 'Tells you when nothing is happening.', tags: ['go'] },
]

function ProjectDemo() {
  return (
    <ProjectList
      projects={projects}
      headingLevel={3}
      live={
        <WireGraph
          label="How Candlestub keeps a promise"
          nodes={[
            { id: 'change', label: 'a change', signal: 'live' },
            { id: 'log', label: 'log', signal: 'live' },
            { id: 'disk', label: 'disk', signal: 'live' },
            { id: 'table', label: 'table', signal: 'live' },
            { id: 'receipt', label: 'your receipt', signal: 'live' },
          ]}
          links={[
            { from: 'change', to: 'log', signal: 'live' },
            { from: 'log', to: 'disk', signal: 'live' },
            { from: 'log', to: 'table', needs: 'optional', signal: 'live' },
            { from: 'disk', to: 'receipt', signal: 'live' },
          ]}
        />
      }
    />
  )
}

export default {
  title: 'ProjectList',
  order: 132,
  wide: true,
  note: 'The first project gets the room, the others open in place. Choose a tag to see fewer.',
  code: '<ProjectList projects={[{ title: "Candlestub", summary: "…", tags: ["storage"], year: 2026 }]} live={<WireGraph … />} />',
  Demo: ProjectDemo,
} satisfies Demo
