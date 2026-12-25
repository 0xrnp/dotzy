import { type CanvasPoint, GROUP, type Size } from './geometry'
import { type Edge, type Item, inLayers, push, type Sheet } from './layers'
import { connected, packGroups, packParts } from './pack'

/** Where links lead, from their first node to their second. */
export type CanvasDirection = 'right' | 'left' | 'down' | 'up'

export interface ArrangeNode {
  id: string
  /** In pixels at life size. A canvas knows them: `canvas.current.nodes()`. */
  width?: number | undefined
  height?: number | undefined
  /** Nodes of one group stay together, with room for the edge and the name of the group. */
  group?: string | undefined
  /** Middle of each named row, from the top of the node, so that links between rows run straight. */
  rows?: ReadonlyMap<string, number> | undefined
}

export interface ArrangeLink {
  from: string
  to: string
  fromPort?: string | undefined
  toPort?: string | undefined
}

export interface ArrangeOptions {
  direction?: CanvasDirection | undefined
  /** Space between two nodes beside each other. */
  gap?: number | undefined
  /** The least space for links, between one layer and the next. */
  layerGap?: number | undefined
  /** How much wider than high the result should be. */
  aspect?: number | undefined
}

const SIZE: Size = { width: 200, height: 40 }
/** With more parts than this, nodes without a group are kept together, which is quicker. */
const PARTS = 24

/**
 * Gives every node a place, in layers along the links. The same input always gives the same
 * places. Nodes never overlap, and nor do groups.
 */
export function arrange(
  nodes: readonly ArrangeNode[],
  links: readonly ArrangeLink[],
  { direction = 'right', gap = 36, layerGap = 108, aspect = 1.8 }: ArrangeOptions = {},
): Map<string, CanvasPoint> {
  // Worked out for links that run to the right. The others lie on their side, or in a mirror.
  const upright = direction === 'down' || direction === 'up'
  const mirrored = direction === 'left' || direction === 'up'
  const turn = ({
    width = SIZE.width,
    height = SIZE.height,
  }: Pick<ArrangeNode, 'width' | 'height'>): Size =>
    upright ? { width: height, height: width } : { width, height }
  const shape = upright ? 1 / aspect : aspect
  const align = mirrored ? 'end' : 'start'

  const known = new Map<string, ArrangeNode>()
  for (const node of nodes) if (!known.has(node.id)) known.set(node.id, node)
  // Nodes without a group go where their links lead, each together with those it is linked to.
  const free = [...known.values()].filter(({ group }) => group === undefined)
  const parts = connected(
    free,
    links.filter(({ from, to }) => [from, to].every((id) => known.get(id)?.group === undefined)),
  )
  const isApart = parts.length <= PARTS
  const partOf = new Map(parts.flatMap((part, i) => part.map(({ id }) => [id, isApart ? i : 0])))
  const nameOf = (id: string) => {
    const group = known.get(id)?.group
    return group === undefined ? `part ${partOf.get(id)}` : `group ${group}`
  }
  const isGroup = (name: string) => name.startsWith('group ')
  const groups = new Map<string, ArrangeNode[]>()
  for (const node of known.values()) push(groups, nameOf(node.id), node)

  const inside = new Map<string, Edge[]>()
  const between: Edge[] = []
  const middle = (node: ArrangeNode, port: string | undefined) => {
    const { height } = turn(node)
    return (upright || port === undefined ? undefined : node.rows?.get(port)) ?? height / 2
  }
  for (const { from, to, fromPort, toPort } of links) {
    const [a, b] = [known.get(from), known.get(to)]
    if (!a || !b || from === to) continue
    const edge = { from, to, out: middle(a, fromPort), in: middle(b, toPort) }
    const [one, other] = [nameOf(from), nameOf(to)]
    if (one === other) push(inside, one, edge)
    else between.push({ ...edge, from: one, to: other })
  }

  // The name of a group is always at its top, whichever way the rest is turned.
  const { side, head } = GROUP
  const extra = turn({ width: 2 * side, height: head + side })
  const inset = upright ? { x: mirrored ? side : head, y: side } : { x: side, y: head }
  const sheets = new Map<string, Sheet>()
  for (const [name, members] of groups) {
    const items = members.map((node): Item => ({ id: node.id, ...turn(node) }))
    const sheet = packParts(
      items,
      inside.get(name) ?? [],
      (part, edges) => inLayers(part, edges, { gap, layerGap, aspect: shape, align }),
      { gap: gap * 1.25, aspect: shape },
    )
    const { width, height } = sheet
    sheets.set(
      name,
      !isGroup(name)
        ? sheet
        : { ...sheet, width: width + extra.width, height: height + extra.height },
    )
  }
  const corners = packGroups(sheets, between, { gap: gap * 1.5, layerGap, aspect: shape })

  const result = new Map<string, CanvasPoint>()
  for (const [id, node] of known) {
    const name = nameOf(id)
    const corner = corners.get(name) ?? { x: 0, y: 0 }
    const own = sheets.get(name)?.places.get(id) ?? { x: 0, y: 0 }
    const { x: before, y: above } = isGroup(name) ? inset : { x: 0, y: 0 }
    const along = corner.x + before + own.x
    const x = Math.round(mirrored ? -along - turn(node).width : along)
    const y = Math.round(corner.y + above + own.y)
    result.set(id, upright ? { x: y, y: x } : { x, y })
  }
  return result
}
