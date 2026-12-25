import type { Signal } from '../engine/signal'
import type { CanvasEnd } from './marks'

/** How much a link matters. It is drawn with three strands, two or one. */
export type CanvasKind = 'strong' | 'weak' | 'loose'

/** A link, seen from one of its nodes. */
export interface CanvasLinkText {
  /** `to` when the link starts at this node, `from` when it ends here. */
  way: 'to' | 'from'
  /** Name of the other node. */
  other: string
  port?: string | undefined
  otherPort?: string | undefined
  end?: CanvasEnd | undefined
  otherEnd?: CanvasEnd | undefined
  signal: Signal
  label?: string | undefined
}

/** Every text the canvas supplies itself. */
export interface CanvasLabels {
  /** How to use it, for assistive technology. */
  help: string
  /** Shown when someone scrolls the page over a canvas they have not entered. */
  wheelHint: string
  touchHint: string
  /** Read after the arrow keys moved a node. */
  moved: (node: string, x: number, y: number) => string
  /** Nodes in a group that is folded. */
  count: (nodes: number) => string
  /** All links of a node in words, because the drawing says nothing to assistive technology. */
  links: (links: readonly CanvasLinkText[]) => string
  empty: string
  controls: string
  zoomIn: string
  zoomOut: string
  /** The button that shows how large everything is. Pressing it shows all of it. */
  fit: (size: string) => string
  overview: string
  overviewHelp: string
}

const SIGNALS: Record<Signal, string> = {
  idle: '',
  lit: '',
  live: '',
  busy: 'busy',
  done: 'done',
  strained: 'strained',
  failed: 'failed',
  down: 'down',
  open: 'not connected',
}
const ENDS: Record<CanvasEnd, string> = {
  arrow: '',
  one: 'one',
  optional: 'one or none',
  many: 'many',
  any: 'any number',
}

function sentence(link: CanvasLinkText): string {
  const { way, other, port, otherPort, end, otherEnd, signal, label } = link
  const ends = [end, otherEnd].map((one) => (one ? ENDS[one] : ''))
  const words = [
    `${port ? `${port} ` : ''}${way} ${other}${otherPort ? ` ${otherPort}` : ''}`,
    ends.every(Boolean) ? ends.join(' to ') : '',
    label ?? '',
    SIGNALS[signal],
  ]
  return `${words.filter(Boolean).join(', ')}.`
}

export const labelsIn = (locale: string | undefined): CanvasLabels => ({
  help: 'Arrow keys go from one to the next, and with Shift they move it. Enter chooses it. Plus and minus zoom, 0 shows everything.',
  wheelHint: 'Hold Ctrl or Cmd to zoom, or press the canvas to move around in it',
  touchHint: 'Use two fingers to move around, or tap first',
  moved: (node, x, y) => `${node} is at ${x.toLocaleString(locale)}, ${y.toLocaleString(locale)}`,
  count: (nodes) => `${nodes.toLocaleString(locale)} inside`,
  links: (links) =>
    links.length === 0
      ? 'No links.'
      : `${links.length.toLocaleString(locale)} ${links.length === 1 ? 'link' : 'links'}: ${links.map(sentence).join(' ')}`,
  empty: 'Nothing here yet',
  controls: 'View',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: (size) => `Show everything. Now at ${size}`,
  overview: 'Overview',
  overviewHelp: 'Arrow keys move the view. Enter shows everything.',
})
