import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Toasts, useToast } from '.'

function Triggers() {
  const toast = useToast()
  const [restored, setRestored] = useState(0)
  return (
    <>
      <Button
        onClick={() =>
          toast({
            title: 'search was deleted',
            signal: 'done',
            action: { label: 'undo', onPress: () => setRestored((n) => n + 1) },
          })
        }
      >
        delete search
      </Button>
      <Button
        variant="quiet"
        onClick={() =>
          toast({
            title: 'deploy failed',
            description: 'The health check in singapore did not answer in 30 seconds.',
            signal: 'failed',
          })
        }
      >
        fail a deploy
      </Button>
      <Button
        variant="quiet"
        onClick={() => toast({ title: 'mumbai is slow', signal: 'strained', duration: 9000 })}
      >
        warn
      </Button>
      <Button
        variant="quiet"
        onClick={() =>
          toast({
            title: 'A very long title that has to wrap inside a narrow screen without spilling out',
            description:
              'orders-db-replica-ap-south-1a-with-a-name-nobody-can-shorten stopped answering.',
          })
        }
      >
        long text
      </Button>
      <p>{restored > 0 ? `restored ${restored} times` : 'Press F6 to reach the toasts.'}</p>
    </>
  )
}

function ToastDemo() {
  return (
    <Toasts>
      <Triggers />
    </Toasts>
  )
}

export default {
  title: 'Toast',
  order: 30,
  note: 'The wire is the time left. Point at it or focus it and both stop. Failures stay.',
  code: "toast({ title: 'search was deleted', action: { label: 'undo', onPress: restore } })",
  Demo: ToastDemo,
} satisfies Demo
