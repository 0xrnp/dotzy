import type { Demo } from '../../site/demo'
import { Switch } from '.'

function SwitchDemo() {
  return (
    <div style={{ display: 'grid', justifyItems: 'start', gap: 4 }}>
      <Switch defaultChecked>email me when a release fails</Switch>
      <Switch>release at night</Switch>
      <Switch>
        also tell everyone on the team who has ever touched this service, even the ones who moved on
      </Switch>
      <Switch disabled defaultChecked>
        audit log, always on
      </Switch>
      <Switch disabled>not on your plan</Switch>
    </div>
  )
}

export default {
  title: 'Switch',
  order: 10,
  note: 'Off is a broken wire. On joins it.',
  code: '<Switch checked={on} onCheckedChange={setOn}>release at night</Switch>',
  Demo: SwitchDemo,
} satisfies Demo
