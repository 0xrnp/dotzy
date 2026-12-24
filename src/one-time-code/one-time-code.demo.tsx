import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { OneTimeCode } from '.'

function OneTimeCodeDemo() {
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState<string>()
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <OneTimeCode
        label="Code from your phone"
        description="123456 is accepted. Anything else is not."
        value={code}
        error={wrong}
        onValueChange={(next) => {
          setCode(next)
          setWrong(undefined)
        }}
        onComplete={(next) =>
          setWrong(next === '123456' ? undefined : 'That code did not match. Try again.')
        }
      />
      <OneTimeCode label="Short code" length={4} defaultValue="42" />
      <OneTimeCode label="Already used" defaultValue="918273" disabled />
    </div>
  )
}

export default {
  title: 'One-time code',
  order: 18,
  note: 'Paste the whole code or type it. Codes from a text message fill in by themselves.',
  code: '<OneTimeCode label="Code" onComplete={verify} error={wrong} />',
  Demo: OneTimeCodeDemo,
} satisfies Demo
