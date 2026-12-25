import type { Demo } from '../../site/demo'
import { SnakeGame } from '.'

export default {
  title: 'SnakeGame',
  order: 150.1,
  note: 'Snake on a board of dots. Two quick turns are both taken, a wall gives one step of warning, and the browser keeps your best.',
  code: `<SnakeGame />`,
  Demo: () => <SnakeGame storageKey="dotwork-demo-snake" />,
} satisfies Demo
