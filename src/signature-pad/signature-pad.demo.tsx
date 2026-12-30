import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { type Signature, SignaturePad, signatureToSvg } from '.'

/** Drawn on another day and stored as it is here. */
const STORED: Signature = {
  kind: 'drawn',
  width: 400,
  height: 160,
  strokes: [
    [
      [70, 108],
      [92, 70],
      [112, 38],
      [118, 40],
      [110, 78],
      [106, 110],
      [118, 92],
      [134, 80],
      [140, 88],
      [134, 108],
      [148, 96],
      [160, 82],
      [164, 92],
      [162, 108],
      [176, 94],
      [190, 82],
      [196, 92],
      [194, 110],
      [212, 104],
      [236, 78],
      [262, 84],
      [250, 106],
      [280, 100],
      [324, 84],
    ],
    [
      [84, 84],
      [124, 78],
    ],
    [[238, 58]],
  ],
}

function Slip({ signature }: { signature: Signature | null }) {
  const svg = signatureToSvg(signature)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 60 }}>
      <span>On the slip:</span>
      {svg ? (
        <img
          src={`data:image/svg+xml,${encodeURIComponent(svg)}`}
          alt="The signature"
          // Paper is white in every theme.
          style={{ height: 56, background: 'white' }}
        />
      ) : (
        <span>nothing yet</span>
      )}
    </div>
  )
}

function SignaturePadDemo() {
  const [signature, setSignature] = useState<Signature | null>(null)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18, width: '100%' }}>
      <div>
        <SignaturePad
          label="received by"
          description="Three boxes, left at the front desk."
          value={signature}
          onValueChange={setSignature}
          required
        />
        <Slip signature={signature} />
      </div>
      <SignaturePad
        label="borrower"
        defaultValue={{ kind: 'typed', name: 'The night shift' }}
        description="For the loan of one ladder."
      />
      <SignaturePad label="house rules" error="Sign before you take the key." />
      <SignaturePad label="signed last week" defaultValue={STORED} disabled />
    </div>
  )
}

export default {
  title: 'SignaturePad',
  order: 52.7,
  note: 'Sign with a finger, a pen or a mouse, or type a name. The value is JSON that fits any size.',
  code: `<SignaturePad label="received by" value={signature} onValueChange={setSignature} />

// here or on a server
const svg = signatureToSvg(signature)`,
  Demo: SignaturePadDemo,
} satisfies Demo
