/** By the first `order` of each. */
const GROUPS: [from: number, name: string][] = [
  [0, 'Wires and buttons'],
  [10, 'Forms'],
  [20, 'Layers and messages'],
  [32, 'Data'],
  [40, 'Data'],
  [41, 'Forms'],
  [41.1, 'Data'],
  [50, 'Forms'],
  [60, 'Finding your way'],
  [70, 'Showing things'],
  [90, 'Data'],
  [92, 'Writing'],
  [93, 'Data'],
  [100, 'AI and tools'],
  [110, 'Explaining'],
  [118, 'Canvas'],
  [120, 'Writing'],
  [130, 'Your own site'],
  [140, 'Made of dots'],
  [150, 'Small games'],
]

export const groupOf = (order: number) => GROUPS.findLast(([from]) => from <= order)?.[1]
