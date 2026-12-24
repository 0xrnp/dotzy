import type { Demo } from '../../site/demo'
import { Badge, Status } from '.'

function StatusDemo() {
  return (
    <>
      <Status signal="live">connected</Status>
      <Status signal="live" color="good">
        healthy
      </Status>
      <Status signal="busy">deploying</Status>
      <Status signal="done">deployed</Status>
      <Status signal="strained">slow</Status>
      <Status signal="failed">failed</Status>
      <Status signal="down">down</Status>
      <Status signal="open">not connected</Status>
      <Status signal="idle">paused</Status>
      <Badge>draft</Badge>
      <Badge tone="strong">new</Badge>
      <Badge tone="strain">over quota</Badge>
      <Badge tone="hot">expired</Badge>
      <Badge>a badge with a much longer label than anyone should give it</Badge>
    </>
  )
}

export default {
  title: 'Status and Badge',
  order: 70,
  note: 'A short wire and the word, for tables and headers. Badge is the small label.',
  code: '<Status signal="live" color="good">healthy</Status>\n<Status signal="strained">slow</Status>\n<Badge tone="hot">expired</Badge>',
  Demo: StatusDemo,
} satisfies Demo
