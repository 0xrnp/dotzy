import { render } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import { useLocale } from './locale'
import { Dotzy } from './provider'

const Amount = ({ own }: { own?: string }) => <>{(1234567.5).toLocaleString(useLocale(own))}</>
const shown = (ui: React.ReactNode) => render(ui).container.textContent

it('writes as the component asks, or else as the page does', () => {
  expect(
    shown(
      <Dotzy locale="en-IN">
        <Amount />
      </Dotzy>,
    ),
  ).toBe('12,34,567.5')
  expect(
    shown(
      <Dotzy locale="en-IN">
        <Amount own="de" />
      </Dotzy>,
    ),
  ).toBe('1.234.567,5')
})

it('puts a locale right that is written with a line, and goes past one that is none', () => {
  const inIndia = (own: string) =>
    shown(
      <Dotzy locale="en_IN">
        <Amount own={own} />
      </Dotzy>,
    )
  expect(inIndia('de_DE')).toBe('1.234.567,5')
  expect(inIndia('not a language')).toBe('12,34,567.5')
  expect(
    shown(
      <Dotzy locale="?">
        <Amount />
      </Dotzy>,
    ),
  ).toBe((1234567.5).toLocaleString())
})

it('writes as the visitor does when nobody asks, and in English on a server', () => {
  expect(shown(<Amount />)).toBe((1234567.5).toLocaleString())
  expect(renderToString(<Amount />)).toBe('1,234,567.5')
  expect(
    renderToString(
      <Dotzy locale="de">
        <Amount />
      </Dotzy>,
    ),
  ).toContain('1.234.567,5')
})
