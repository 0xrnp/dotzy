import { pages } from 'virtual:dotwork/pages'
import { act } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './app'
import { render } from './render'
import { open } from './router'

const guides = pages.filter(({ kind }) => kind === 'guide').map(({ href }) => href)
/** One of each kind. Every demo by itself is hydrated in `src/test`. */
const addresses = [
  '/',
  '/components',
  '/guides',
  ...guides,
  ...['button', 'command', 'date-picker', 'dotwork', 'site-frame'].map(
    (name) => `/components/${name}`,
  ),
]
/** All of these get the one file that was drawn for `/404`. */
const wrong = ['/nowhere', '/components/nowhere', '/guides/nowhere/else', '/guides/%']

beforeEach(() => {
  vi.stubGlobal('scrollTo', () => {})
})
afterEach(() => {
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

it.each([
  ...addresses.map((address) => [address, address]),
  ...wrong.map((address) => [address, '/404']),
])('%s is in the browser what its file %s says', async (address, file) => {
  const problems: string[] = []
  const note = vi.spyOn(console, 'error').mockImplementation((...all) => {
    problems.push(all.map(String).join(' '))
  })
  const root = document.body.appendChild(document.createElement('div'))
  root.innerHTML = (await render(file)).html
  const page = <App first={await open(address)} />
  let leave = () => {}
  await act(async () => {
    const drawn = hydrateRoot(root, page, {
      onRecoverableError: (error) => problems.push(String(error)),
    })
    leave = () => drawn.unmount()
  })
  expect(root.querySelectorAll('h1')).toHaveLength(1)
  act(leave)
  note.mockRestore()
  expect(problems).toEqual([])
})
