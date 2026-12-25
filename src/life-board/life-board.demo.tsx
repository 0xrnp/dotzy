import type { Demo } from '../../site/demo'
import { LifeBoard } from '.'

export default {
  title: 'LifeBoard',
  order: 150.2,
  note: "Conway's game of life that a visitor can draw into. Choose a pattern, play it or go step by step, and open the rules to see them work.",
  code: `<LifeBoard defaultPattern="Glider gun" columns={40} autoStart />`,
  wide: true,
  Demo: () => <LifeBoard columns={40} rows={24} size={16} defaultPattern="Glider gun" autoStart />,
} satisfies Demo
