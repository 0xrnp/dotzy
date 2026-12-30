import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Field } from '../field'
import { Prose } from '../prose'
import { QRCode } from '.'

const PAGE = 'https://dotzy.0xrnp.in/components/qr-code'

function QRCodeDemo() {
  const [text, setText] = useState('The moon was full, the tram was late.')
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '32px 56px', width: '100%' }}>
      <div style={{ display: 'grid', gap: 12, justifyItems: 'start', alignContent: 'start' }}>
        <QRCode value={PAGE} label="A code that opens this page on a phone" />
        <Prose>
          <a href={PAGE}>Open this page</a>
        </Prose>
      </div>
      <div style={{ display: 'grid', gap: 20, flex: '1 1 260px', maxWidth: 420 }}>
        <Field
          label="Write something, then scan it"
          value={text}
          onValueChange={setText}
          autoComplete="off"
        />
        <QRCode value={text} label="A code with the text of the field" correction="high" />
      </div>
    </div>
  )
}

export default {
  title: 'QRCode',
  order: 145.5,
  note: 'A code to scan, made of dots. They move into the next code when the text changes. It stays dark on light in every theme, because many scanners do not read the reverse.',
  code: '<QRCode value="https://dotzy.0xrnp.in" label="A code that opens the website" />',
  Demo: QRCodeDemo,
} satisfies Demo
