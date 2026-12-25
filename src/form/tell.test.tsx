import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import { HeldInput } from './held-input'
import { useTell } from './tell'

function Counter() {
  const [count, setCount] = useState(0)
  const { input, changed } = useTell(String(count))
  const more = () => {
    changed()
    setCount(count + 1)
  }
  return (
    <>
      <button type="button" onClick={more}>
        by hand
      </button>
      <button type="button" onClick={() => setCount(count + 1)}>
        by the page
      </button>
      <HeldInput ref={input} name="count" value={String(count)} onFocus={() => {}} />
    </>
  )
}

it('tells a form of React, which listens with onChange, of what a person changes', async () => {
  const heard = vi.fn()
  render(
    <form onChange={(event) => heard(new FormData(event.currentTarget).get('count'))}>
      <Counter />
    </form>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'by hand' }))
  expect(heard.mock.calls).toEqual([['1']])
  await userEvent.click(screen.getByRole('button', { name: 'by the page' }))
  expect(heard).toHaveBeenCalledTimes(1)
  await userEvent.click(screen.getByRole('button', { name: 'by hand' }))
  expect(heard.mock.calls).toEqual([['1'], ['3']])
})
