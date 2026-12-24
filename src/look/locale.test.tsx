import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import { useLocale } from './locale'
import { Dotwork } from './provider'

const Amount = ({ own }: { own?: string }) => <>{(1234567.5).toLocaleString(useLocale(own))}</>
const shown = (ui: React.ReactNode) => render(ui).container.textContent

it('writes as the component asks, or else as the page does', () => {
  expect(
    shown(
      <Dotwork locale="en-IN">
        <Amount />
      </Dotwork>,
    ),
  ).toBe('12,34,567.5')
  expect(
    shown(
      <Dotwork locale="en-IN">
        <Amount own="de" />
      </Dotwork>,
    ),
  ).toBe('1.234.567,5')
})

it('writes as the visitor does when nobody asks, and in English on a server', () => {
  expect(shown(<Amount />)).toBe((1234567.5).toLocaleString())
  expect(renderToString(<Amount />)).toBe('1,234,567.5')
  expect(
    renderToString(
      <Dotwork locale="de">
        <Amount />
      </Dotwork>,
    ),
  ).toContain('1.234.567,5')
})
