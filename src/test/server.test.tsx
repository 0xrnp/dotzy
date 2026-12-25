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

/** Safari writes "Sep" and "at" where a server writes "Sept" and a comma, in the same language. */
it.each(demos)('$title keeps the dates of a server that writes them its own way', ({ Demo }) => {
  const page = (
    <Dotwork>
      <Demo />
    </Dotwork>
  )
  const ours = Intl.DateTimeFormat
  class Theirs extends ours {
    constructor(...asked: ConstructorParameters<typeof ours>) {
      super(...asked)
      const write = this.format
      Object.defineProperty(this, 'format', {
        value: (date?: Date | number) => `${write(date)}\u200b`,
      })
    }
    override formatRange(...ends: Parameters<Intl.DateTimeFormat['formatRange']>) {
      return `${super.formatRange(...ends)}\u200b`
    }
  }
  vi.stubGlobal('Intl', Object.create(Intl, { DateTimeFormat: { value: Theirs } }))
  const box = document.body.appendChild(document.createElement('div'))
  box.innerHTML = renderToString(page)
  vi.unstubAllGlobals()
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  const problems: string[] = []
  let leave = () => {}
  act(() => {
    const root = hydrateRoot(box, page, {
      onRecoverableError: (error) => problems.push(String(error)),
    })
    leave = () => root.unmount()
  })
  act(leave)
  box.remove()
  quiet.mockRestore()
  expect(problems).toEqual([])
})
