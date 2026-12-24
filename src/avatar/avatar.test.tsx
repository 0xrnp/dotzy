import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar, AvatarGroup, initials } from '.'

describe('initials', () => {
  it.each([
    ['Pixel Teapot', 'PT'],
    ['pixel old teapot', 'PT'],
    ['Zed', 'Z'],
    ['月兔', '月'],
    ['Комета Ежова', 'КЕ'],
    ['  (Moss)  Lantern ', 'ML'],
    ['e\u0301toile', 'E\u0301'],
    ['🦊', '🦊'],
    ['', '?'],
  ])('%s gives %s', (name, expected) => {
    expect(initials(name)).toBe(expected)
  })
})

describe('Avatar', () => {
  it('is named by the person and says presence', () => {
    render(<Avatar name="Pixel Teapot" signal="open" />)
    const avatar = screen.getByRole('img', { name: 'Pixel Teapot, Offline' })
    expect(avatar.textContent).toBe('PT')
  })
})

describe('AvatarGroup', () => {
  it('shows max faces and names the rest', () => {
    const people = ['Ada Kettle', 'Bo Fern', 'Cy Plum', 'Di Moth'].map((name) => ({ name }))
    render(<AvatarGroup people={people} max={2} />)
    expect(screen.getAllByRole('img')).toHaveLength(3)
    expect(screen.getByRole('img', { name: '2 more: Cy Plum, Di Moth' }).textContent).toBe('+2')
  })
})
