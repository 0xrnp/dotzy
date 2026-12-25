import { pages } from 'virtual:dotwork/pages'
import { renderToString } from 'react-dom/server'
import { App } from './app'
import { open, titleOf } from './router'

/** Every address of the site, and one that does not exist. */
export const paths = ['/', '/components', '/guides', ...pages.map(({ href }) => href), '/404']

export async function render(path: string) {
  const view = await open(path)
  return { title: titleOf(view), note: view.note, html: renderToString(<App first={view} />) }
}
