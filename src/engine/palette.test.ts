import { expect, it } from 'vitest'
import { cssColor } from './palette'

it('writes a colour of the theme, of work, or of your own as CSS', () => {
  expect(cssColor('good')).toBe('var(--dw-good)')
  // Nobody has to set the colours of work.
  expect(cssColor('done')).toBe('var(--dw-done, var(--dw-accent))')
  expect(cssColor('#3fb950')).toBe('#3fb950')
  expect(cssColor('var(--mine)')).toBe('var(--mine)')
})
