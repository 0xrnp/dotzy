import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { expect, it } from 'vitest'
import {
  Checkbox,
  Combobox,
  NumberField,
  OneTimeCode,
  PasswordField,
  RadioGroup,
  Select,
  Slider,
  Switch,
  TimeField,
} from '..'

const options = [
  { value: 'a', label: 'Apple' },
  { value: 'b', label: 'Birch' },
]
const choose = async () => {
  await userEvent.click(screen.getByRole('combobox'))
  await userEvent.click(await screen.findByRole('option', { name: 'Birch' }))
}
const type = (value: string) => (box: HTMLElement) => {
  const input = box.querySelector('input:not([aria-hidden])')
  if (input) fireEvent.input(input, { target: { value } })
  if (input) fireEvent.blur(input)
}
const FIELDS: [string, ReactElement, (box: HTMLElement) => unknown][] = [
  [
    'Checkbox',
    <Checkbox key="1" name="x" defaultChecked>
      x
    </Checkbox>,
    () => userEvent.click(screen.getByRole('checkbox')),
  ],
  [
    'Switch',
    <Switch key="2" name="x" defaultChecked>
      x
    </Switch>,
    () => userEvent.click(screen.getByRole('switch')),
  ],
  [
    'RadioGroup',
    <RadioGroup key="3" label="x" name="x" options={options} defaultValue="a" />,
    () => userEvent.click(screen.getByRole('radio', { name: 'Birch' })),
  ],
  ['Select', <Select key="4" label="x" name="x" options={options} defaultValue="a" />, choose],
  ['Combobox', <Combobox key="5" label="x" name="x" options={options} defaultValue="a" />, choose],
  [
    'Slider',
    <Slider key="6" label="x" name="x" defaultValue={20} />,
    () => fireEvent.change(screen.getByRole('slider'), { target: { value: '50' } }),
  ],
  ['NumberField', <NumberField key="7" label="x" name="x" defaultValue={2} />, type('7')],
  ['PasswordField', <PasswordField key="8" label="x" name="x" defaultValue="old" />, type('new')],
  ['OneTimeCode', <OneTimeCode key="9" label="x" name="x" />, type('1')],
  ['TimeField', <TimeField key="10" label="x" name="x" defaultValue="09:00" />, type('10:30')],
]

it.each(FIELDS)('takes %s back when its form is reset', async (_, field, change) => {
  const { container } = render(<form>{field}</form>)
  const form = container.querySelector('form') as HTMLFormElement
  const now = () => ({
    sent: [...new FormData(form)],
    shown: [...form.querySelectorAll('input')].map((input) => [input.value, input.checked]),
    said: [
      form.textContent,
      ...[...form.querySelectorAll('[aria-checked]')].map((e) => e.ariaChecked),
    ],
  })
  await act(async () => {})
  const before = now()
  await act(async () => change(container))
  await act(async () => {})
  expect(now()).not.toEqual(before)
  await act(async () => form.reset())
  await act(async () => {})
  expect(now()).toEqual(before)
})
