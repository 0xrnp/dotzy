import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { Form } from '../form'
import type { TreeItem } from '../tree'
import { TreePicker, type TreePickerProps } from '.'

const items: TreeItem[] = [
  {
    id: 'photos',
    label: 'Photos',
    children: [
      { id: 'coast', label: 'Coast' },
      { id: 'garden', label: 'Garden' },
      { id: 'cache', label: 'Cache', disabled: true },
    ],
  },
  {
    id: 'papers',
    label: 'Papers',
    children: [
      {
        id: 'house',
        label: 'House',
        children: [
          { id: 'lease', label: 'Lease' },
          { id: 'meter', label: 'Meter' },
        ],
      },
      { id: 'recipes', label: 'Recipes' },
    ],
  },
  { id: 'music', label: 'Music' },
]
const picker = (props: Partial<TreePickerProps> = {}) => (
  <TreePicker label="Backup" items={items} {...props} />
)
const item = (name: string) => screen.getByRole('treeitem', { name })
const names = () => screen.getAllByRole('treeitem').map((one) => one.textContent)
const state = (name: string) => item(name).getAttribute('aria-checked')
const here = () => document.activeElement?.textContent
const press = (keys: string) => userEvent.keyboard(keys)
const search = (text: string) => userEvent.type(screen.getByRole('searchbox'), text)
const said = () => screen.getAllByRole('status').map((one) => one.textContent)
const all = ['photos', 'papers', 'house']

it('checks a parent when all in it is, and says mixed when some is', async () => {
  const onValueChange = vi.fn()
  render(picker({ defaultExpanded: all, defaultValue: ['lease'], onValueChange }))
  expect(screen.getByRole('tree', { name: 'Backup' })).toBeTruthy()
  expect([state('Papers'), state('House'), state('Lease')]).toEqual(['mixed', 'mixed', 'true'])
  await userEvent.click(item('Meter'))
  expect(onValueChange).toHaveBeenLastCalledWith(['lease', 'meter'])
  expect([state('Papers'), state('House')]).toEqual(['mixed', 'true'])
  await userEvent.click(item('Papers'))
  expect(onValueChange).toHaveBeenLastCalledWith(['lease', 'meter', 'recipes'])
  expect(screen.getByText('3 chosen')).toBeTruthy()
  await userEvent.click(item('Papers'))
  expect(onValueChange).toHaveBeenLastCalledWith([])
  expect(screen.getByText('Nothing chosen')).toBeTruthy()
})

it('leaves disabled ones as they are when the parent is pressed', async () => {
  const onValueChange = vi.fn()
  const { unmount } = render(picker({ defaultExpanded: all, onValueChange }))
  await userEvent.click(item('Cache'))
  expect(onValueChange).not.toHaveBeenCalled()
  await userEvent.click(item('Photos'))
  expect(onValueChange).toHaveBeenLastCalledWith(['coast', 'garden'])
  expect(state('Photos')).toBe('mixed')
  await userEvent.click(item('Photos'))
  expect(onValueChange).toHaveBeenLastCalledWith([])
  unmount()
  render(picker({ defaultExpanded: all, defaultValue: ['photos'], onValueChange }))
  expect(state('Photos')).toBe('true')
  await userEvent.click(item('Photos'))
  expect(onValueChange).toHaveBeenLastCalledWith(['cache'])
})

it('is one stop for Tab, and moves with the keys of a tree', async () => {
  render(picker({ searchable: false }))
  await userEvent.tab()
  expect(here()).toBe('Photos')
  await press('{ArrowRight}')
  expect(names()).toContain('Coast')
  await press('{ArrowRight}')
  expect(here()).toBe('Coast')
  await press(' ')
  expect(state('Coast')).toBe('true')
  await press('{ArrowLeft}')
  expect(here()).toBe('Photos')
  await press('{ArrowLeft}')
  expect(names()).toEqual(['Photos', 'Papers', 'Music'])
  await press('{End}')
  expect(here()).toBe('Music')
  await press('p')
  expect(here()).toBe('Photos')
  await press('p')
  expect(here()).toBe('Papers')
  await press('{Home}*')
  expect(names()).toEqual([
    'Photos',
    'Coast',
    'Garden',
    'Cache',
    'Papers',
    'House',
    'Recipes',
    'Music',
  ])
  expect(screen.getAllByRole('treeitem').filter((one) => one.tabIndex === 0)).toHaveLength(1)
  await userEvent.tab()
  expect(document.activeElement).toBe(document.body)
})

it('goes the other way in a page that reads from right to left', async () => {
  render(<div dir="rtl">{picker({ searchable: false })}</div>)
  // The test browser does not work out the direction by itself.
  screen.getByRole('tree').style.direction = 'rtl'
  await userEvent.tab()
  await press('{ArrowLeft}{ArrowLeft}')
  expect(here()).toBe('Coast')
  await press('{ArrowRight}{ArrowRight}')
  expect(names()).toHaveLength(3)
})

it('keeps the parents of what it finds, and what is chosen but hidden', async () => {
  const onValueChange = vi.fn()
  render(picker({ defaultValue: ['coast', 'recipes'], onValueChange }))
  await search('LEA')
  expect(names()).toEqual(['Papers', 'House', 'Lease'])
  expect(said()[0]).toBe('1 found')
  expect(screen.getByText('2 chosen, 2 of them not shown now')).toBeTruthy()
  // Only what is shown: the meter is in the house too, and Recipes stays chosen.
  await userEvent.click(item('Papers'))
  expect(onValueChange).toHaveBeenLastCalledWith(['coast', 'lease', 'recipes'])
  await userEvent.click(item('Papers'))
  expect(onValueChange).toHaveBeenLastCalledWith(['coast', 'recipes'])
  await userEvent.clear(screen.getByRole('searchbox'))
  await search('house')
  // What is in something that was found is there too, closed.
  expect(names()).toEqual(['Papers', 'House'])
  await userEvent.click(item('House'))
  expect(onValueChange).toHaveBeenLastCalledWith(['coast', 'lease', 'meter', 'recipes'])
  await press('{ArrowRight}')
  expect(names()).toEqual(['Papers', 'House', 'Lease', 'Meter'])
  await userEvent.type(screen.getByRole('searchbox'), 'zz')
  expect(screen.queryAllByRole('treeitem')).toHaveLength(0)
  expect(said()[0]).toBe('Nothing found')
  await press('{Escape}')
  expect(names()).toEqual(['Photos', 'Papers', 'Music'])
})

it('goes from the search to the tree, and Enter there does not send the form', async () => {
  const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())
  render(<form onSubmit={onSubmit}>{picker()}</form>)
  await search('music{Enter}')
  expect(onSubmit).not.toHaveBeenCalled()
  await press('{ArrowDown}{Enter}')
  expect(here()).toBe('Music')
  expect(state('Music')).toBe('true')
})

it('loads children when they are asked for, fails in words, and tries again', async () => {
  const answers = [
    Promise.reject(new Error('no')),
    Promise.resolve([{ id: 'scan', label: 'Scan' }]),
  ]
  answers[0]?.catch(() => {})
  const loadChildren = vi.fn(async () => (await answers[loadChildren.mock.calls.length - 1]) ?? [])
  const onLoadError = vi.fn()
  const onValueChange = vi.fn()
  render(
    picker({
      items: [{ id: 'old', label: 'Old disk', lazy: true }],
      loadChildren,
      onLoadError,
      onValueChange,
    }),
  )
  expect(loadChildren).not.toHaveBeenCalled()
  // Chosen before anyone knows what is in it.
  await userEvent.click(item('Old disk'))
  expect(onValueChange).toHaveBeenLastCalledWith(['old'])
  act(() => void press('{ArrowRight}'))
  await waitFor(() => expect(said()).toContain('Loading Old disk'))
  expect(item('Old disk').getAttribute('aria-busy')).toBe('true')
  const again = await screen.findByRole('treeitem', { name: 'Could not load. Try again' })
  expect(said()).toContain('Old disk could not be loaded')
  expect(onLoadError).toHaveBeenCalledOnce()
  await userEvent.click(again)
  await screen.findByRole('treeitem', { name: 'Scan' })
  expect(here()).toBe('Old disk')
  expect(state('Scan')).toBe('true')
  await userEvent.click(item('Scan'))
  expect(onValueChange).toHaveBeenLastCalledWith([])
})

it('says that a search leaves out what was never loaded', async () => {
  render(picker({ items: [{ id: 'old', label: 'Old', lazy: true }], loadChildren: async () => [] }))
  await search('o')
  expect(said()[0]).toBe('1 found. What was not opened yet is not searched.')
})

it('counts in a form: it is sent short, has to be filled in, and is reset', async () => {
  const onSubmit = vi.fn(async (_: FormData) => {})
  render(
    <Form onSubmit={onSubmit} actions={<button type="reset">Undo</button>}>
      {picker({ name: 'folders', required: true, defaultExpanded: all })}
    </Form>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Send' }))
  expect(onSubmit).not.toHaveBeenCalled()
  await userEvent.click(await screen.findByRole('link', { name: /Backup/ }))
  expect(here()).toBe('Photos')
  await userEvent.click(item('House'))
  await userEvent.click(screen.getByRole('button', { name: /Send|again/ }))
  await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
  expect(onSubmit.mock.calls[0]?.[0].get('folders')).toBe('["house"]')
  await search('coast')
  await userEvent.click(screen.getByRole('button', { name: 'Undo' }))
  expect(screen.getByText('Nothing chosen')).toBeTruthy()
  expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('')
})

it('says what is wrong, and can be read but not changed while disabled', async () => {
  const onValueChange = vi.fn()
  const { rerender } = render(picker({ error: 'Too much for the disk.', description: 'Nightly.' }))
  expect(screen.getByRole('tree').getAttribute('aria-invalid')).toBe('true')
  expect(screen.getByText('Too much for the disk.')).toBeTruthy()
  rerender(picker({ disabled: true, name: 'folders', onValueChange }))
  await userEvent.click(item('Music'))
  expect(onValueChange).not.toHaveBeenCalled()
  await press('{Home}{ArrowRight}')
  expect(names()).toContain('Coast')
})

it('has words for a tree with nothing in it, and keeps ids that it does not know', async () => {
  const onValueChange = vi.fn()
  const { rerender } = render(picker({ items: [], value: ['gone'] }))
  expect(screen.getByText('Nothing here')).toBeTruthy()
  rerender(picker({ value: ['gone'], onValueChange }))
  await userEvent.click(item('Music'))
  expect(onValueChange).toHaveBeenLastCalledWith(['music', 'gone'])
})

it('opens and checks 5,000 with only the rows in view on the page', async () => {
  const many = [
    {
      id: 'top',
      label: 'Top',
      children: Array.from({ length: 5000 }, (_, i) => ({ id: `n${i}`, label: `Name ${i}` })),
    },
  ]
  const onValueChange = vi.fn()
  render(picker({ items: many, onValueChange, searchable: false }))
  await userEvent.tab()
  await press('{ArrowRight}')
  expect(screen.getAllByRole('treeitem').length).toBeLessThan(60)
  expect(item('Name 3').getAttribute('aria-setsize')).toBe('5000')
  await press(' ')
  expect(onValueChange.mock.calls[0]?.[0]).toHaveLength(5000)
  expect(screen.getByText('5,000 chosen')).toBeTruthy()
  await press('{End}')
  expect(here()).toBe('Name 4999')
})
