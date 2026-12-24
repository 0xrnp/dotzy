import type { Demo } from '../../site/demo'
import { Skeleton } from '.'

function SkeletonDemo() {
  return (
    <div aria-busy="true" style={{ display: 'flex', gap: 16, width: '100%' }}>
      <Skeleton width={48} height={48} style={{ flex: 'none' }} />
      <div style={{ display: 'grid', gap: 14, flex: 1, minWidth: 0 }}>
        <Skeleton lines={3} />
        <Skeleton height={80} />
      </div>
    </div>
  )
}

export default {
  title: 'Skeleton',
  order: 74,
  note: 'The shape of what is coming. A wave passes through the dots while you wait.',
  code: '<div aria-busy="true"><Skeleton lines={3} /></div>',
  Demo: SkeletonDemo,
} satisfies Demo
