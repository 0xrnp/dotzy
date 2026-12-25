import { describe, expect, it } from 'vitest'
import { clearAhead, move, newSnake, type Snake, turn } from './snake'

const ground = { columns: 9, rows: 7, walls: true }
const places = (snake: Snake) => snake.body.map(({ column, row }) => [column, row])
const never = () => 0

describe('snake', () => {
  it('starts in the middle row with food straight ahead', () => {
    const snake = newSnake(ground)
    expect(places(snake)).toEqual([
      [3, 3],
      [2, 3],
      [1, 3],
    ])
    expect(snake.food).toEqual({ column: 6, row: 3 })
    expect(clearAhead(snake)).toBe(5)
  })

  it('takes two quick turns one after the other, and never turns back into itself', () => {
    const snake = newSnake(ground)
    turn(snake, 'left')
    expect(snake.turns).toEqual([])
    turn(snake, 'up')
    turn(snake, 'up')
    turn(snake, 'down')
    turn(snake, 'left')
    turn(snake, 'action')
    expect(snake.turns).toEqual(['up', 'left'])
    move(snake, never)
    move(snake, never)
    expect(places(snake)[0]).toEqual([2, 2])
    for (const key of ['up', 'right', 'down', 'left', 'up'] as const) turn(snake, key)
    expect(snake.turns).toHaveLength(3)
  })

  it('grows by the food, which never appears on it', () => {
    const snake = newSnake(ground)
    move(snake, never)
    move(snake, never)
    expect(move(snake, () => 0.999999)).toBe('ate')
    expect(snake.body).toHaveLength(4)
    expect(snake.food).toEqual({ column: 8, row: 6 })
    for (let i = 0; i < 40; i++) {
      snake.food = { column: 7, row: 3 }
      const fresh = { ...snake, body: [...snake.body] }
      move(fresh, Math.random)
      expect(places(fresh)).not.toContainEqual([fresh.food?.column, fresh.food?.row])
    }
  })

  it('gives one step of warning at a wall, which a late turn can use', () => {
    const snake = newSnake(ground)
    snake.food = null
    for (let i = 0; i < 5; i++) expect(move(snake, never)).toBe('moved')
    expect(move(snake, never)).toBe('wait')
    expect(places(snake)[0]).toEqual([8, 3])
    turn(snake, 'up')
    expect(move(snake, never)).toBe('moved')
    for (let i = 0; i < 2; i++) move(snake, never)
    expect(move(snake, never)).toBe('wait')
    expect(move(snake, never)).toBe('died')
  })

  it('drops the turns that were to follow one that a wall refused', () => {
    const snake: Snake = {
      ...newSnake(ground),
      body: [
        { column: 3, row: 0 },
        { column: 2, row: 0 },
        { column: 1, row: 0 },
      ],
      food: null,
    }
    turn(snake, 'up')
    turn(snake, 'left')
    expect(move(snake, never)).toBe('wait')
    // Left was to follow up. From heading right it would be into its own neck.
    expect(move(snake, never)).toBe('moved')
    expect(places(snake)[0]).toEqual([4, 0])
  })

  it('comes back on the other side without walls', () => {
    const snake = newSnake({ ...ground, walls: false })
    snake.food = null
    for (let i = 0; i < 6; i++) move(snake, never)
    expect(places(snake)[0]).toEqual([0, 3])
    turn(snake, 'up')
    for (let i = 0; i < 4; i++) move(snake, never)
    expect(places(snake)[0]).toEqual([0, 6])
    expect(clearAhead(snake)).toBeNull()
  })

  it('may follow its own tail, and dies where it bites itself', () => {
    const square = [
      { column: 1, row: 1 },
      { column: 2, row: 1 },
      { column: 2, row: 2 },
      { column: 1, row: 2 },
    ]
    const snake: Snake = { ...newSnake(ground), body: [...square], way: 'left', food: null }
    turn(snake, 'down')
    expect(move(snake, never)).toBe('moved')
    const longer: Snake = {
      ...snake,
      body: [...square, { column: 0, row: 2 }],
      way: 'left',
      turns: [],
      warned: false,
    }
    turn(longer, 'down')
    expect(move(longer, never)).toBe('wait')
    turn(longer, 'down')
    expect(move(longer, never)).toBe('died')
  })

  it('wins when there is no room left', () => {
    const snake: Snake = {
      ...newSnake({ columns: 4, rows: 1, walls: true }),
      body: [
        { column: 2, row: 0 },
        { column: 1, row: 0 },
        { column: 0, row: 0 },
      ],
      food: { column: 3, row: 0 },
    }
    expect(move(snake, never)).toBe('won')
    expect(snake.food).toBeNull()
  })
})
