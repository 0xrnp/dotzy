import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Diagram } from './diagram'

it('moves its own nodes, and nothing inside them', () => {
  const { container } = render(
    <Diagram
      label="parts"
      nodes={[{ id: 'a', content: <span data-node="a" data-label="a" data-head="a" /> }]}
      links={[]}
      place={() => ({
        width: 100,
        height: 100,
        nodes: new Map([['a', [10, 20]]]),
        paths: new Map(),
      })}
    />,
  )
  const styleOf = (selector: string) =>
    container.querySelector<HTMLElement>(selector)?.style.transform
  expect(styleOf('.dw-diagram-node')).toContain('translate(10px, 20px)')
  expect(styleOf('.dw-diagram-node span')).toBe('')
})
