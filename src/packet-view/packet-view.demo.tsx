import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl } from '../toggle'
import { type PacketField, PacketView } from '.'

/** Invented, with addresses that are kept for examples. The checksums are right. */
export const ipv4: PacketField[] = [
  {
    name: 'Version',
    bits: 4,
    value: 4,
    note: 'Which kind of header this is. It is always `4` here.',
  },
  {
    name: 'Header length',
    bits: 4,
    value: 5,
    note: 'Counted in rows of 32 bits. With 5 rows there are no options after the addresses.',
  },
  {
    name: 'DSCP',
    bits: 6,
    value: 0,
    note: 'How urgent the packet is. Most networks leave it at 0 and treat all packets alike.',
  },
  {
    name: 'ECN',
    bits: 2,
    value: 0,
    note: 'A router that is almost full can say so here, instead of dropping the packet.',
  },
  {
    name: 'Total length',
    bits: 16,
    value: 40,
    note: 'Header and data together, in bytes. With 16 bits a packet can never be longer than 65535.',
  },
  {
    name: 'Identification',
    bits: 16,
    value: '0x1C46',
    note: 'When a packet is cut into parts, all of them carry the same number, so they can be put together again.',
  },
  {
    name: 'Flags',
    bits: 3,
    value: '010',
    note: 'The middle bit is on. It says: do not cut this packet, drop it if it is too long.',
  },
  {
    name: 'Fragment offset',
    bits: 13,
    value: 0,
    note: 'Where this part belongs in the packet that was cut, in steps of 8 bytes.',
  },
  {
    name: 'Time to live',
    bits: 8,
    value: 64,
    note: 'Every router takes 1 away, and at 0 the packet is dropped. So nothing goes round in circles for ever.',
  },
  {
    name: 'Protocol',
    bits: 8,
    value: '6 (TCP)',
    note: 'What is inside: `6` is TCP and `17` is UDP.',
  },
  {
    name: 'Header checksum',
    bits: 16,
    value: '0x3245',
    note: 'A sum over this header. Every router works it out again, because it has changed the time to live.',
  },
  { name: 'Source address', bits: 32, value: '192.0.2.10', note: 'Where the answer should go.' },
  {
    name: 'Destination address',
    bits: 32,
    value: '198.51.100.7',
    note: 'The only field that most routers need to choose the next stop.',
  },
]

const flag = (name: string, value: number, note: string): PacketField => ({
  name,
  bits: 1,
  value,
  note,
})
export const tcp: PacketField[] = [
  {
    name: 'Source port',
    bits: 16,
    value: 51514,
    note: 'Picked at random by the one that calls, so that the answer finds the right program.',
  },
  {
    name: 'Destination port',
    bits: 16,
    value: 443,
    note: 'Which service is asked for. `443` is HTTPS.',
  },
  {
    name: 'Sequence number',
    bits: 32,
    value: 2712847316,
    note: 'The number of the first byte in here. It starts anywhere, so that a stranger cannot guess it.',
  },
  {
    name: 'Acknowledgment number',
    bits: 32,
    value: 0,
    note: 'The next byte that is expected from the other side. It counts only when ACK is 1.',
  },
  { name: 'Data offset', bits: 4, value: 5, note: 'Length of this header, in rows of 32 bits.' },
  { name: 'Reserved', bits: 4, value: 0, note: 'Kept free for later.' },
  flag('CWR', 0, 'I heard that the network is full, and I am sending less.'),
  flag('ECE', 0, 'The network told me that it is full.'),
  flag('URG', 0, 'Part of the data is urgent. Hardly anyone uses it.'),
  flag('ACK', 0, 'The acknowledgment number counts. It is 1 in every packet after the first.'),
  flag('PSH', 0, 'Hand the data to the program now, do not wait for more.'),
  flag('RST', 0, 'Something is wrong, so this connection ends at once.'),
  flag('SYN', 1, 'I want to start a connection, and this is my first sequence number.'),
  flag('FIN', 0, 'I have nothing more to send.'),
  {
    name: 'Window',
    bits: 16,
    value: 64240,
    note: 'How many bytes the sender of this can take now. This keeps a fast computer from flooding a slow one.',
  },
  {
    name: 'Checksum',
    bits: 16,
    value: '0x982F',
    note: 'A sum over header, data and both addresses, to find bits that changed on the way.',
  },
  {
    name: 'Urgent pointer',
    bits: 16,
    value: 0,
    note: 'Where the urgent data ends. It counts only when URG is 1.',
  },
]

const HEADERS = { ipv4, tcp }

function PacketViewDemo() {
  const [header, setHeader] = useState<keyof typeof HEADERS>('ipv4')
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', maxWidth: 960 }}>
      <div style={{ maxWidth: 320 }}>
        <SegmentedControl
          label="header"
          options={[
            { value: 'ipv4', label: 'IPv4' },
            { value: 'tcp', label: 'TCP' },
          ]}
          value={header}
          onValueChange={setHeader}
        />
      </div>
      <PacketView
        key={header}
        label={header === 'ipv4' ? 'IPv4 header' : 'TCP header'}
        fields={HEADERS[header]}
        defaultSelected={header === 'ipv4' ? 'Time to live' : 'SYN'}
      />
    </div>
  )
}

export default {
  title: 'PacketView',
  order: 114.6,
  wide: true,
  note: 'The fields of a header as rows of 32 bits, as network documents draw them. Point at one to read what it is for.',
  code: `<PacketView
  label="UDP header"
  fields={[
    { name: 'Source port', bits: 16, value: 51514 },
    { name: 'Destination port', bits: 16, value: 53, note: 'DNS listens here.' },
    { name: 'Length', bits: 16, value: 40, note: 'Header and data, in bytes.' },
    { name: 'Checksum', bits: 16 },
  ]}
/>`,
  Demo: PacketViewDemo,
} satisfies Demo
