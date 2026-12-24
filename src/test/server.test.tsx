import { act } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { Demo } from '../../site/demo'
import { Dotwork } from '../look/provider'

const demos = Object.values(
  import.meta.glob<Demo>('../*/*.demo.tsx', { eager: true, import: 'default' }),
)

/** Blogs and portfolios are made on a server, so the browser must find what it would draw itself. */
it.each(demos)('$title is the same from a server and in the browser', ({ Demo }) => {
  const page = (
    <Dotwork>
      <Demo />
    </Dotwork>
  )
  const problems: string[] = []
  const note = vi.spyOn(console, 'error').mockImplementation((...all) => {
    problems.push(all.map(String).join(' '))
  })
  const box = document.body.appendChild(document.createElement('div'))
  box.innerHTML = renderToString(page)
  let leave = () => {}
  act(() => {
    const root = hydrateRoot(box, page, {
      onRecoverableError: (error) => problems.push(String(error)),
    })
    leave = () => root.unmount()
  })
  act(leave)
  box.remove()
  note.mockRestore()
  expect(problems).toEqual([])
})
