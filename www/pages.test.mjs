import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { groupOf } from '../site/groups.ts'
import * as dotzy from '../src/index.ts'
import {
  readComponents,
  readFiles,
  readGuides,
  readVersions,
  sinceOf,
  versionsOf,
} from './docs.mjs'
import { OTHER_NAMES } from './names.mjs'
import { NOT_YET, RELEASED } from './released.ts'

const components = readComponents()
const guides = readGuides()
const files = readFiles(components, guides)

describe('the website', () => {
  it('has a page for every exported component', () => {
    const exported = Object.entries(dotzy)
      .filter(([name, value]) => /^[A-Z][a-z]/.test(name) && typeof value === 'function')
      .map(([name]) => name)
    const shown = new Set(components.flatMap((page) => page.components.map(({ name }) => name)))
    expect(exported.length).toBeGreaterThan(130)
    expect(exported.filter((name) => !shown.has(name))).toEqual([])
  })

  it('gives each page an address of its own, a group and a Markdown file', () => {
    const slugs = components.map(({ slug }) => slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    expect(components.filter(({ demo }) => !groupOf(demo.order))).toEqual([])
    for (const slug of slugs) {
      expect(files.get(`/components/${slug}.md`)).toContain('## Example')
      expect(files.get('/llms.txt')).toContain(`/components/${slug}.md)`)
    }
  })

  it('has every guide, and none leads to a page that is not there', () => {
    const slugs = guides.map(({ slug }) => slug)
    expect(slugs).toEqual(expect.arrayContaining(['install', 'themes']))
    const places = new Set([
      '/',
      '/components',
      '/guides',
      ...files.keys(),
      ...components.map(({ slug }) => `/components/${slug}`),
      ...slugs.map((slug) => `/guides/${slug}`),
    ])
    const dead = guides.flatMap(({ slug, body }) =>
      [...body.replace(/^```[\s\S]*?^```/gm, '').matchAll(/\]\(([^)#\s]+)/g)]
        .map(([, to]) => to.replace(/^(?:\.\/)?([\w-]+)\.md$/, '/guides/$1'))
        .filter((to) => !/^https?:/.test(to) && !places.has(to))
        .map((to) => `${slug}: ${to}`),
    )
    expect(dead).toEqual([])
  })

  it('writes a guide as Markdown without what only works on the site', () => {
    const themes = files.get('/guides/themes.md')
    expect(themes).toMatch(/^# Themes, live\n/)
    expect(themes).not.toContain('theme-gallery')
    expect(themes).not.toContain('<Gallery')
    if (!RELEASED) expect(files.get('/guides/install.md')).toContain(NOT_YET)
    // An import in an example stays.
    expect(files.get('/guides/install.md')).toContain(
      "import { Button, Dotzy } from '@0xrnp/dotzy'",
    )
  })

  it('says what came with each version, with this one on top', () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
    const versions = readVersions()
    expect(versions[0].version).toBe(version)
    const slugs = components.map(({ slug }) => slug)
    expect(versions.flatMap(({ added }) => added).filter((slug) => !slugs.includes(slug))).toEqual(
      [],
    )
    expect(files.get('/guides/whats-new.md')).toContain(`## ${version}`)
  })

  it('finds the version of a component by the changelog', () => {
    const versions = versionsOf(
      [
        '# Changelog',
        '## 0.3.0 (2027-02-01)',
        '### New components',
        '- [Comet](https://dotzy.0xrnp.in/components/comet): it has a tail.',
        '### Changes',
        '- [Button](https://dotzy.0xrnp.in/components/button) is quicker.',
        '## 0.2.0 (2027-01-20)',
        '### New components',
        '- [Moon](https://dotzy.0xrnp.in/components/moon)',
        '## 0.1.0',
        '- The first.',
      ].join('\n'),
    )
    expect(versions.map(({ version, date }) => [version, date])).toEqual([
      ['0.3.0', '2027-02-01'],
      ['0.2.0', '2027-01-20'],
      ['0.1.0', undefined],
    ])
    expect(['comet', 'moon', 'button'].map((slug) => sinceOf(versions, slug))).toEqual([
      '0.3.0',
      '0.2.0',
      '0.1.0',
    ])
  })

  it('knows other names only for pages that are there', () => {
    const slugs = new Set([...components, ...guides].map(({ slug }) => slug))
    expect(Object.keys(OTHER_NAMES).filter((slug) => !slugs.has(slug))).toEqual([])
  })
})
