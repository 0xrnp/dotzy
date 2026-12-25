import type { GuideInfo, LoadedGuide } from 'virtual:dotwork/pages'
import type { ComponentProps } from 'react'
import { Article, mdxComponents } from '../src'
import { Neighbours, PageTools } from './component-page'
import { Link } from './router'

/** Guides link to each other as files, such as `theming.md`. */
const pageOf = (href: string) => href.replace(/^(?:\.\/)?([\w-]+)\.mdx?(#.*)?$/, '/guides/$1$2')

const Anchor = mdxComponents.a
const components = {
  ...mdxComponents,
  a: ({ href = '', ...rest }: ComponentProps<'a'>) =>
    pageOf(href).startsWith('/') ? (
      <Link {...rest} href={pageOf(href)} className="dw-mdx-link" />
    ) : (
      <Anchor {...rest} href={href} />
    ),
}

interface GuideProps {
  path: string
  guide: GuideInfo
  Body: LoadedGuide['default']
}

export function GuidePage({ path, guide, Body }: GuideProps) {
  return (
    <div className="www-guide">
      <Article title={guide.title} summary={guide.note} contents headings={guide.headings}>
        <PageTools path={path} />
        <Body components={components} />
      </Article>
      <Neighbours path={path} />
    </div>
  )
}
