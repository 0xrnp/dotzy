import { curve, largest, type Point } from '../engine/geometry'
import { curveDown } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

export const BALANCER = 'balancer'
export const clientKey = (name: string) => `client ${name}`
export const serverKey = (id: string) => `server ${id}`
/** The request of a step. Each step has its own, so that it starts at its client. */
export const requestKey = (step: number) => `request ${step}`
export const wireIn = (name: string) => `in ${name}`
export const wireOut = (id: string) => `out ${id}`

const EDGE = 6
const AWAY = 5
/** As in the style sheet, with 3 between two of them. */
const DOT = 9
const GAP = { servers: 12, clients: 12, down: 44, least: 46, most: 150 }

interface Parts {
  clients: readonly string[]
  servers: readonly string[]
  /** Key of the request, and its place among the dots of a server. Without one it stays at the balancer. */
  request: { key: string; server: string | undefined; nth: number } | undefined
}

/**
 * Clients on the left, the balancer in the middle and the servers on the right. On a small screen
 * the clients stand above the balancer, so that the servers keep their room.
 */
export function arrangeBalancer(
  { clients, servers, request }: Parts,
  sizes: Sizes,
  room: number,
): Plan {
  const senders = clients.map((name) => ({ name, ...sizes.node(clientKey(name)) }))
  const boxes = servers.map((id) => ({ id, ...sizes.node(serverKey(id)) }))
  const balancer = sizes.node(BALANCER)
  const total = (all: readonly { height: number }[], gap: number) =>
    all.reduce((sum, { height }) => sum + height, 0) + Math.max(0, all.length - 1) * gap
  const widest = (all: readonly { width: number }[]) =>
    largest(
      all.map(({ width }) => width),
      0,
    )
  const [tall, high] = [total(boxes, GAP.servers), total(senders, GAP.clients)]
  const wide = widest(senders) + balancer.width + widest(boxes) + 2 * EDGE
  const isNarrow = wide + 2 * GAP.least > room
  const left = isNarrow ? Math.max(widest(senders), balancer.width) : widest(senders)
  const rest = isNarrow ? room - left - widest(boxes) - 2 * EDGE : (room - wide) / 2
  const gap = Math.min(GAP.most, Math.max(GAP.least, rest))

  const stack = high + GAP.down + balancer.height
  const height = Math.max(tall, isNarrow ? stack : Math.max(high, balancer.height)) + 2 * EDGE
  const middle = height / 2
  const nodes = new Map<string, Point>()
  const paths = new Map<string, readonly Point[]>()

  const balancerX = isNarrow ? EDGE + left / 2 : EDGE + left + gap + balancer.width / 2
  // In the narrow shape it stands in the middle of the servers when the clients have room above.
  const balancerY = isNarrow ? Math.max(middle, EDGE + stack - balancer.height / 2) : middle
  nodes.set(BALANCER, [balancerX, balancerY])

  let top = isNarrow ? balancerY - balancer.height / 2 - GAP.down - high : middle - high / 2
  senders.forEach((box, i) => {
    const y = top + box.height / 2
    top += box.height + GAP.clients
    nodes.set(clientKey(box.name), [EDGE + left / 2, y])
    if (!isNarrow) {
      paths.set(
        wireIn(box.name),
        curve(
          [EDGE + (left + box.width) / 2 + AWAY, y],
          [balancerX - balancer.width / 2 - AWAY, balancerY],
        ),
      )
      return
    }
    const end: Point = [balancerX, balancerY - balancer.height / 2 - AWAY]
    if (i === senders.length - 1) {
      paths.set(wireIn(box.name), curveDown([balancerX, y + box.height / 2 + AWAY], end))
      return
    }
    // Past the clients below it.
    const side = EDGE + left + 8 + (senders.length - 2 - i) * 5
    paths.set(wireIn(box.name), [
      ...curve([EDGE + (left + box.width) / 2 + AWAY, y], [side, y + 12], 8),
      ...curveDown([side, end[1] - GAP.down], end),
    ])
  })

  const serverLeft =
    balancerX + balancer.width / 2 + (isNarrow ? (left - balancer.width) / 2 : 0) + gap
  let serverTop = middle - tall / 2
  for (const { id, width, height } of boxes) {
    const y = serverTop + height / 2
    serverTop += height + GAP.servers
    nodes.set(serverKey(id), [serverLeft + width / 2, y])
    paths.set(
      wireOut(id),
      curve([balancerX + balancer.width / 2 + AWAY, balancerY], [serverLeft - AWAY, y]),
    )
  }

  if (request) {
    const at = request.server === undefined ? undefined : nodes.get(serverKey(request.server))
    nodes.set(
      request.key,
      at
        ? [serverLeft + DOT / 2 + request.nth * (DOT + 3), at[1] + 1]
        : [balancerX, balancerY + balancer.height / 2 + 12],
    )
  }
  return {
    width: Math.max(room, serverLeft + widest(boxes) + EDGE),
    height: Math.max(height, balancerY + balancer.height / 2 + 24),
    nodes,
    paths,
  }
}
