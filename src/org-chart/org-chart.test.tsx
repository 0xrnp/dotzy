import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OrgChart, type OrgChartProps, type OrgPerson } from '.'
import { arrangePeople } from './arrange'
import { readPeople, visibleMembers } from './people'

const people: OrgPerson[] = [
  { id: 'cy', name: 'Cy', role: 'Wages', manager: 'bo' },
  { id: 'ada', name: 'Ada', role: 'Runs it' },
  { id: 'bo', name: 'Bo', role: 'Money', manager: 'ada' },
  { id: 'di', name: 'Di', manager: 'ada' },
  { id: 'eli', name: 'Eli', manager: 'cy' },
]
const chart = (props: Partial<OrgChartProps> = {}) => (
  <OrgChart label="team" people={people} {...props} />
)
const names = () => screen.queryAllByRole('treeitem').map((card) => card.getAttribute('aria-label'))
const card = (name: RegExp) => screen.getByRole('treeitem', { name })
const here = () => document.activeElement?.getAttribute('aria-label')?.split(',')[0]
const press = (keys: string) => userEvent.keyboard(keys)
const quiet = () => vi.spyOn(console, 'warn').mockImplementation(() => {})
afterEach(() => vi.restoreAllMocks())

describe('OrgChart', () => {
  it('says who everyone is, on which level, and how many are below', () => {
    render(chart())
    expect(screen.getByRole('tree', { name: 'team' })).toBeTruthy()
    expect(names()).toEqual([
      'Ada, Runs it, 4 people below',
      'Bo, Money, 2 people below',
      'Cy, Wages, 1 person below',
      'Di',
    ])
    const bo = card(/^Bo/)
    expect(bo.getAttribute('aria-level')).toBe('2')
    expect(bo.getAttribute('aria-setsize')).toBe('2')
    expect(bo.getAttribute('aria-expanded')).toBe('true')
    expect(card(/^Cy/).getAttribute('aria-expanded')).toBe('false')
    expect(card(/^Di/).getAttribute('aria-expanded')).toBeNull()
  })

  it('has one stop for Tab, and arrows that follow the tree', async () => {
    render(chart())
    await userEvent.tab()
    expect(here()).toBe('Ada')
    await press('{ArrowRight}{ArrowDown}')
    expect(here()).toBe('Cy')
    await press('{ArrowRight}{ArrowRight}')
    expect(here()).toBe('Eli')
    await press('{ArrowLeft}{ArrowLeft}')
    expect(here()).toBe('Cy')
    expect(names()).toHaveLength(4)
    await press('{End}')
    expect(here()).toBe('Di')
    await press('b')
    expect(here()).toBe('Bo')
    await userEvent.tab()
    expect(document.activeElement).toBe(document.body)
  })

  it('opens everyone on the same level with *', async () => {
    const onExpandedChange = vi.fn()
    render(chart({ defaultExpanded: ['ada'], onExpandedChange }))
    act(() => card(/^Di/).focus())
    await press('*')
    expect(onExpandedChange).toHaveBeenLastCalledWith(['ada', 'bo'])
  })

  it('mirrors the arrows on a right-to-left page', async () => {
    render(<div style={{ direction: 'rtl' }}>{chart()}</div>)
    await userEvent.tab()
    await press('{ArrowLeft}')
    expect(here()).toBe('Bo')
    await press('{ArrowRight}')
    expect(card(/^Bo/).getAttribute('aria-expanded')).toBe('false')
  })

  it('chooses a person, and opens a branch without choosing', async () => {
    const onSelect = vi.fn()
    const onExpandedChange = vi.fn()
    render(chart({ onSelect, onExpandedChange }))
    await userEvent.click(screen.getByText('2 people below'))
    expect(onExpandedChange).toHaveBeenLastCalledWith(['ada'])
    expect(onSelect).not.toHaveBeenCalled()
    await userEvent.click(screen.getByText('Di'))
    expect(onSelect).toHaveBeenLastCalledWith('di', people[3])
    expect(card(/^Di/).getAttribute('aria-selected')).toBe('true')
    await press('{Home}{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith('ada', people[1])
  })

  it('opens the way to a person whom the page chooses', async () => {
    const { rerender } = render(chart({ selected: 'eli' }))
    expect(card(/^Eli/).getAttribute('aria-selected')).toBe('true')
    await userEvent.click(screen.getByText('4 people below'))
    expect(names()).toHaveLength(1)
    rerender(chart({ selected: 'cy' }))
    expect(card(/^Cy/).getAttribute('aria-selected')).toBe('true')
    rerender(chart({ selected: null }))
    expect(screen.queryByRole('treeitem', { selected: true })).toBeNull()
  })

  it('opens people who arrive later, and says when there is nobody', () => {
    const { rerender } = render(chart({ people: [] }))
    expect(screen.getByText('Nobody here yet')).toBeTruthy()
    expect(screen.queryByRole('tree')).toBeNull()
    rerender(chart())
    expect(names()).toHaveLength(4)
  })

  it('loses nobody when the list is wrong, and tells the developer', () => {
    const warn = quiet()
    const wrong: OrgPerson[] = [
      { id: 'a', name: 'A', manager: 'gone' },
      { id: 'x', name: 'X', manager: 'b' },
      { id: 'b', name: 'B', manager: 'c' },
      { id: 'c', name: 'C', manager: 'b' },
      { id: 'self', name: 'Self', manager: 'self' },
      { id: 'a', name: 'Second A' },
      { id: 'top', name: 'Top' },
    ]
    render(chart({ people: wrong }))
    expect(names()).toHaveLength(7)
    expect(card(/^C/).getAttribute('aria-level')).toBe('2')
    const said = warn.mock.calls.join('\n')
    expect(said).toContain('the manager of "a" is "gone", who is not in the list')
    expect(said).toContain('there is more than one "a"')
    expect(said).toContain('the managers of "b", "c" go round in a circle')
    expect(said).toContain('the managers of "self" go round in a circle')
    expect(said).toContain('2 people have no manager')
  })

  it('reads a chain of 20,000 people, and one circle of them', () => {
    const chain = Array.from({ length: 20_000 }, (_, i) => ({
      id: `${i}`,
      name: `${i}`,
      manager: i === 0 ? '19999' : `${i - 1}`,
    }))
    const org = readPeople(chain)
    expect(org.members).toHaveLength(20_000)
    expect(org.members[0]?.below).toBe(19_999)
  })

  it('keeps the focus on a card when it closes', () => {
    render(chart())
    const ada = card(/^Ada/)
    act(() => ada.focus())
    fireEvent.keyDown(ada, { key: 'ArrowLeft' })
    expect(names()).toHaveLength(1)
    expect(here()).toBe('Ada')
  })
})

describe('arrangePeople', () => {
  const size = { width: 216, height: 60 }
  const sizes = { node: () => size, label: () => size }
  const crew = (count: number): OrgPerson[] => [
    { id: 'lead', name: 'Lead' },
    ...Array.from({ length: count }, (_, i) => ({ id: `${i}`, name: `${i}`, manager: 'lead' })),
  ]
  const plan = (list: OrgPerson[], room: number, mirrored = false) => {
    const org = readPeople(list)
    const all = visibleMembers(org, new Set(org.members.map(({ key }) => key)))
    return arrangePeople(all, sizes, room, new Set(), mirrored)
  }
  const apart = (points: readonly (readonly [number, number])[]) => {
    const boxes = points.toSorted((a, b) => a[1] - b[1])
    return boxes.every(([x, y], i) => {
      for (let k = i + 1; k < boxes.length; k++) {
        const [ox, oy] = boxes[k] ?? [0, 0]
        if (oy - y >= size.height) return true
        if (Math.abs(ox - x) < size.width) return false
      }
      return true
    })
  }

  it.each([
    [12, 1400],
    [12, 320],
    [2, 700],
    [499, 1400],
  ])('stays inside the room with %i people in %i pixels, and nothing overlaps', (count, room) => {
    const { width, nodes, paths } = plan(crew(count), room)
    expect(width).toBe(room)
    expect(nodes.size).toBe(count + 1)
    expect(paths.size).toBe(count)
    for (const [x] of nodes.values()) {
      expect(x - size.width / 2).toBeGreaterThanOrEqual(0)
      expect(x + size.width / 2).toBeLessThanOrEqual(room)
    }
    expect(apart([...nodes.values()])).toBe(true)
  })

  it('puts 12 people in columns where there is room, and in one list where there is none', () => {
    const across = (room: number) =>
      new Set([...plan(crew(12), room).nodes].filter(([id]) => id !== 'lead').map(([, [x]]) => x))
    expect(across(1400).size).toBe(4)
    expect(across(320).size).toBe(1)
  })

  it('stays inside a phone with 60 levels', () => {
    const deep = Array.from({ length: 60 }, (_, i) => ({
      id: `${i}`,
      name: `${i}`,
      manager: i ? `${i - 1}` : null,
    }))
    expect(plan(deep, 320).width).toBe(320)
  })

  it('is mirrored on a right-to-left page', () => {
    const [left, right] = [plan(crew(3), 1400), plan(crew(3), 1400, true)]
    for (const [key, [x, y]] of left.nodes) {
      expect(right.nodes.get(key)?.[0]).toBeCloseTo(1400 - x)
      expect(right.nodes.get(key)?.[1]).toBe(y)
    }
  })
})
