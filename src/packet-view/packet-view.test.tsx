import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type PacketField, PacketView, type PacketViewProps } from '.'
import { ipv4, tcp } from './packet-view.demo'

const udp: PacketField[] = [
  { name: 'Source port', bits: 16, value: 51514 },
  { name: 'Destination port', bits: 16, value: 53, note: '`53` is DNS.' },
  { name: 'Length', bits: 16, value: 40 },
  { name: 'Checksum', bits: 16 },
  { name: 'Data', bits: 256 },
]
const view = (more: Partial<PacketViewProps> = {}) => (
  <PacketView label="UDP header" fields={udp} {...more} />
)
const read = () => [...screen.getByRole('tabpanel').children].map((part) => part.textContent)
const chosen = () => screen.getByRole('tab', { selected: true }).getAttribute('aria-label')

afterEach(() => vi.restoreAllMocks())

describe('PacketView', () => {
  it('names each field with its length, and explains the first one', () => {
    render(view())
    expect(screen.getByRole('figure', { name: 'UDP header' })).toBeTruthy()
    expect(screen.getAllByRole('tab').map((tab) => tab.getAttribute('aria-label'))).toEqual([
      'Source port, 16 bits, 2 bytes',
      'Destination port, 16 bits, 2 bytes',
      'Length, 16 bits, 2 bytes',
      'Checksum, 16 bits, 2 bytes',
      'Data, 256 bits, 32 bytes',
    ])
    expect(read()).toEqual(['Source portbits 0 to 15, 16 bits, 2 bytes', '51514'])
  })

  it('goes from field to field with the arrow keys, also to the row below', async () => {
    const onSelectedChange = vi.fn()
    render(view({ onSelectedChange }))
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')
    expect(chosen()).toContain('Destination port')
    expect(read()).toEqual(['Destination portbits 16 to 31, 16 bits, 2 bytes', '53', '53 is DNS.'])
    await userEvent.keyboard('{ArrowDown}')
    expect(chosen()).toContain('Checksum')
    expect(document.activeElement).toBe(screen.getByRole('tab', { selected: true }))
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(chosen()).toContain('Data')
    await userEvent.keyboard('{ArrowUp}{ArrowLeft}')
    expect(chosen()).toContain('Destination port')
    await userEvent.keyboard('{End}{Home}')
    expect(chosen()).toContain('Source port')
    expect(onSelectedChange.mock.calls.map(([id]) => id)).toEqual([
      'Destination port',
      'Checksum',
      'Data',
      'Length',
      'Destination port',
      'Data',
      'Source port',
    ])
  })

  it('explains what a mouse points at, on every row of the field', () => {
    const { container } = render(view())
    const last = [...container.querySelectorAll('.dz-packet-piece')].at(-1)
    if (!last) throw new Error('no pieces')
    fireEvent.pointerEnter(last, { pointerType: 'touch' })
    expect(chosen()).toContain('Source port')
    fireEvent.pointerEnter(last, { pointerType: 'mouse' })
    expect(chosen()).toContain('Data')
    fireEvent.click(screen.getByRole('tab', { name: /^Length/ }))
    expect(chosen()).toContain('Length')
    fireEvent.click(last)
    expect(chosen()).toContain('Data')
  })

  it('leaves the choice to the page, and starts where it says', () => {
    const { unmount } = render(view({ defaultSelected: 'Length' }))
    expect(chosen()).toContain('Length')
    unmount()
    const { rerender } = render(view({ selected: 'Checksum' }))
    fireEvent.click(screen.getByRole('tab', { name: /^Length/ }))
    expect(chosen()).toContain('Checksum')
    rerender(view({ selected: 'Length' }))
    expect(chosen()).toContain('Length')
  })

  it('takes the words of the page', () => {
    render(
      view({
        labels: { size: (bits) => `${bits} Bit`, place: (first, last) => `Bit ${first}-${last}` },
      }),
    )
    expect(read()[0]).toBe('Source portBit 0-15, 16 Bit')
  })

  it('draws what it can of wrong fields, and says what is wrong', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { rerender } = render(
      view({
        fields: [
          { name: 'a', bits: 0 },
          { name: 'b', bits: 8 },
          { name: 'b', bits: 8 },
        ],
        selected: 'z',
      }),
    )
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'PacketView: "a" has 0 bits, but a field needs a whole number of them.',
      'PacketView: there is more than one "b", so give each an id of its own.',
      'PacketView: in `selected`, field "z" does not exist.',
    ])
    rerender(view({ fields: [] }))
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.getByText('No fields yet')).toBeTruthy()
  })

  it('has headers in its demo that fill whole rows', () => {
    for (const fields of [ipv4, tcp])
      expect(fields.reduce((sum, { bits }) => sum + bits, 0)).toBe(160)
  })
})
