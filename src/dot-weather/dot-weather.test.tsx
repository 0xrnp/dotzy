import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import type { Pen } from '../dot-morph/scene'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { DotWeather, type DotWeatherKind } from '.'
import { Bolts } from './bolt'
import { change, skyOf } from './sky'
import { Weather, type WeatherLook } from './weather'

const KINDS: DotWeatherKind[] = ['sun', 'clouds', 'rain', 'storm', 'snow', 'fog', 'wind']
const look = (rest: Partial<WeatherLook> = {}): WeatherLook => ({
  weather: 'rain',
  night: false,
  strength: 1,
  speed: 1,
  sun: 'accent',
  water: 'good',
  ...rest,
})
/** The dots of a frame, by their colour: 0 ink, 1 sun and lightning, 2 water. */
function count(weather: Weather): [number, number, number] {
  const found: [number, number, number] = [0, 0, 0]
  const pen: Pen = {
    dot: (x, y, radius, strength, tone) => {
      expect([x, y, radius, strength].every(Number.isFinite)).toBe(true)
      if (strength > 0.05) found[tone as 0]++
    },
  }
  weather.draw(pen)
  return found
}
const made = (rest?: Partial<WeatherLook>) => {
  const weather = new Weather()
  weather.show(look(rest))
  weather.fit(400, 300, true)
  return weather
}

afterEach(stop)
keepsToScenes(<DotWeather weather="storm">Port Ellery</DotWeather>, { seconds: 6 })

describe('the sky', () => {
  it.each(KINDS)('has something to see in %s, by day and by night', (weather) => {
    for (const night of [false, true]) {
      const [ink, sun, water] = count(made({ weather, night }))
      expect(ink + sun + water).toBeGreaterThan(150)
      expect(water > 0).toBe(weather === 'rain' || weather === 'storm')
    }
  })

  it('goes over from one into the next, and arrives', () => {
    const weather = made({ weather: 'rain' })
    const [, , before] = count(weather)
    weather.show(look({ weather: 'sun' }))
    weather.step(0.3, 'lively')
    const [, , between] = count(weather)
    expect(between).toBeGreaterThan(0)
    expect(between).toBeLessThan(before)
    for (let i = 0; i < 300; i++) weather.step(0.05, 'lively')
    expect(count(weather)[2]).toBe(0)
  })

  it('is there at once for who wants no movement', () => {
    const weather = made({ weather: 'rain' })
    weather.show(look({ weather: 'snow' }))
    expect(weather.step(0, 'off')).toBe(false)
    expect(count(weather)[2]).toBe(0)
  })

  it('takes a name that is none, and a strength that is none', () => {
    expect(skyOf('constructor' as DotWeatherKind, false, 1).sun).toBe(1)
    for (const strength of [Number.NaN, -1, Number.POSITIVE_INFINITY, 0])
      count(made({ strength, speed: strength, weather: 'snow' }))
    const sky = skyOf('rain', false, 1)
    expect(change(sky, skyOf('rain', false, 1), 0.1)).toBe(false)
  })
})

describe('lightning', () => {
  it('never flashes more than three times in a second, however often somebody presses', () => {
    const bolts = new Bolts()
    const place = () => ({ from: { x: 50, y: 20 }, to: { x: 60, y: 200 } })
    const flashes: number[] = []
    let [before, rising] = [0, false]
    for (let i = 0; i < 60 * 20; i++) {
      bolts.hit(place().from, place().to)
      bolts.step(1 / 60, 1, place)
      const { glow } = bolts
      // A flash is a rise of more than a tenth, as WCAG counts it.
      if (glow > before + 0.1 && !rising) {
        flashes.push(i / 60)
        rising = true
      }
      if (glow < before) rising = false
      before = glow
    }
    expect(flashes.length).toBeGreaterThan(10)
    for (const at of flashes)
      expect(flashes.filter((other) => other >= at && other < at + 1).length).toBeLessThan(4)
  })
})

describe('speed', () => {
  it('does not hurry the lightning', () => {
    const step = vi.spyOn(Bolts.prototype, 'step')
    made({ weather: 'storm', speed: 5 }).step(0.05, 'lively')
    expect(step.mock.calls[0]?.[0]).toBe(0.05)
  })

  it('of 0 still lets snow come and go', () => {
    const weather = made({ weather: 'snow', speed: 0 })
    weather.show(look({ weather: 'sun', speed: 0 }))
    for (let i = 0; i < 400; i++) weather.step(0.05, 'lively')
    const [ink] = count(weather)
    expect(ink).toBe(count(made({ weather: 'sun', speed: 0 }))[0])
  })
})

describe('DotWeather', () => {
  it('says the weather in words, or leaves it to those in front', () => {
    const { rerender, container } = render(<DotWeather weather="fog">Six degrees</DotWeather>)
    expect(container.textContent).toContain('Fog')
    rerender(
      <DotWeather weather="fog" label="">
        Six degrees
      </DotWeather>,
    )
    expect(container.textContent).toBe('Six degrees')
  })

  it('strikes where the sky is pressed, and not behind a button', async () => {
    vi.useFakeTimers()
    sizeOf(300, 200)
    watchCanvas()
    const press = vi.spyOn(Weather.prototype, 'press')
    render(
      <DotWeather weather="storm">
        <button type="button">Forecast</button>
      </DotWeather>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Forecast' }), { detail: 1 })
    expect(press).not.toHaveBeenCalled()
    const box = document.querySelector('.dz-dot-weather')
    // A finger that goes down to scroll is no press.
    if (box) fireEvent.pointerDown(box, { clientX: 100, clientY: 150 })
    expect(press).not.toHaveBeenCalled()
    if (box) fireEvent.click(box, { clientX: 100, clientY: 150, detail: 1 })
    expect(press).toHaveBeenCalledTimes(1)
    await pass(0.2)
  })

  it('has a button that stops it, only while it moves', () => {
    const { rerender } = render(<DotWeather />)
    act(() => screen.getByRole('button', { name: 'Stop the weather' }).click())
    expect(screen.getByRole('button', { name: 'Let the weather move' })).toBeDefined()
    rerender(<DotWeather speed={0} />)
    expect(screen.queryByRole('button')).toBeNull()
    render(
      <Dotzy motion="calm">
        <DotWeather />
      </Dotzy>,
    )
    expect(screen.queryByRole('button')).toBeNull()
  })
})
