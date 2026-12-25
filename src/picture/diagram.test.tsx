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
  expect(styleOf('.dz-diagram-node')).toContain('translate(10px, 20px)')
  expect(styleOf('.dz-diagram-node span')).toBe('')
})

it('gives an arrow the colour of its link', () => {
  const nodes = [
    { id: 'a', content: 'a' },
    { id: 'b', content: 'b' },
  ]
  const { container } = render(
    <Diagram
      label="parts"
      nodes={nodes}
      links={[
        {
          key: 'own',
          from: 'a',
          to: 'b',
          look: { signal: 'done', strands: 3, color: 'good' },
          arrow: true,
        },
        { key: 'none', from: 'b', to: 'a', look: { signal: 'done', strands: 3 }, arrow: true },
      ]}
      place={() => ({ width: 1, height: 1, nodes: new Map(), paths: new Map() })}
    />,
  )
  const colorOf = (key: string) =>
    container
      .querySelector<HTMLElement>(`[data-head="${key}"]`)
      ?.style.getPropertyValue('--dz-head')
  expect(colorOf('own')).toBe('var(--dz-good)')
  expect(colorOf('none')).toBe('')
})
