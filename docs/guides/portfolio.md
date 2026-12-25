---

title: A portfolio
description: A header, a first screen, projects, work history and activity on one page.
order: 6
---

# A portfolio

The page is made of five parts: `SiteHeader`, `Hero`, `ProjectList`,
`Experience` and `SiteFooter`.

```tsx
import {
  type ActivityDay,
  Activity,
  Button,
  Dotwork,
  Experience,
  Hero,
  type Project,
  ProjectList,
  SiteFooter,
  SiteHeader,
  Status,
  ThemePicker,
  useSavedTheme,
} from 'dotwork'

const links = [
  { label: 'work', href: '#work' },
  { label: 'writing', href: '/posts' },
]

const projects: Project[] = [
  {
    title: 'tidewatch',
    summary: 'Tide times that work without a signal.',
    tags: ['web', 'maps'],
    year: 2026,
    status: <Status signal="live">in use</Status>,
    href: 'https://example.com/tidewatch',
  },
]

const days: ActivityDay[] = [
  { date: '2026-11-02', count: 4 },
  { date: '2026-11-03', count: 1 },
]

export function Portfolio() {
  const saved = useSavedTheme()
  return (
    <Dotwork {...saved.provider}>
      <div style={{ maxWidth: 840, margin: '0 auto', padding: '0 16px' }}>
        <SiteHeader name="Asha Rao" links={links} theme={<ThemePicker {...saved.picker} />} />
        <main id="content">
          <Hero
            name="Asha Rao"
            tagline="I build small tools that stay up."
            intro="Web engineer in Pune, mostly maps and timetables."
            actions={<Button>write to me</Button>}
          />
          <section id="work">
            <h2>Work</h2>
            <ProjectList projects={projects} />
          </section>
          <section>
            <h2>Experience</h2>
            <Experience
              roles={[
                {
                  title: 'Engineer',
                  org: 'Harbour Labs',
                  start: '2024-03',
                  did: ['Rebuilt the offline sync.'],
                  outcome: 'Half as many support mails.',
                },
              ]}
            />
          </section>
          <Activity label="commits" data={days} end="2026-11-30" />
        </main>
        <SiteFooter links={[{ label: 'mail', href: 'mailto:asha@example.com' }]}>
          Asha Rao
        </SiteFooter>
      </div>
    </Dotwork>
  )
}
```

- The library does not lay out your page. Header and footer run to the edge of
  what holds them, so give the page a column of its own.
- `SiteHeader` has a link that skips to `#content`, so give your `main` that id,
  or set `contentId`.
- Search over your pages and posts is `<SiteSearch pages={...} posts={...} />`,
  given to the header as `search`.
- With a router, give `renderLink={(props) => <Link {...props} />}` to every
  component that has links.
- `NotFound` is a ready 404 page.
