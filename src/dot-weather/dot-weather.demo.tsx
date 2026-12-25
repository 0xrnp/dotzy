import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Switch } from '../switch'
import { SegmentedControl } from '../toggle'
import { DotWeather, type DotWeatherKind } from '.'

const places: Record<DotWeatherKind, { degrees: number; text: string }> = {
  storm: { degrees: 21, text: 'Boats stay in the harbour until nine. Press the sky.' },
  rain: { degrees: 14, text: 'Until about four, then dry. Bring the good coat.' },
  snow: { degrees: -3, text: 'Eleven centimetres by the morning. The upper road is closed.' },
  sun: { degrees: 27, text: 'Not a drop before Sunday. The baths are open until eight.' },
  clouds: { degrees: 17, text: 'Bright now and then. Good for a long walk.' },
  fog: { degrees: 6, text: 'You can see as far as the church. Ferries sound their horns.' },
  wind: { degrees: 12, text: 'From the west, and stronger on the bridge. Hold on to your hat.' },
}
const kinds = Object.keys(places) as DotWeatherKind[]

function DotWeatherDemo() {
  const [weather, setWeather] = useState<DotWeatherKind>('storm')
  const [night, setNight] = useState(false)
  const { degrees, text } = places[weather]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, width: '100%' }}>
      <DotWeather
        weather={weather}
        night={night}
        style={{
          display: 'grid',
          alignContent: 'end',
          minHeight: 'clamp(400px, 46vw, 560px)',
          padding: 'clamp(24px, 5vw, 64px)',
        }}
      >
        <h3 style={{ margin: 0, fontSize: 'clamp(20px, 2.4vw, 28px)' }}>Port Ellery</h3>
        <p
          style={{
            margin: '6px 0 10px',
            fontSize: 'clamp(56px, 9vw, 112px)',
            fontWeight: 650,
            lineHeight: 1,
          }}
        >
          {degrees}°
        </p>
        <p style={{ maxWidth: '27em', margin: 0 }}>{text}</p>
      </DotWeather>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px 32px' }}>
        <SegmentedControl
          label="weather"
          options={kinds.map((value) => ({ value, label: value }))}
          value={weather}
          onValueChange={setWeather}
          style={{ flex: '1 1 480px' }}
        />
        <Switch checked={night} onCheckedChange={setNight}>
          night
        </Switch>
      </div>
    </div>
  )
}

export default {
  title: 'DotWeather',
  order: 143.4,
  wide: true,
  note: 'Weather in dots behind your words: rain that splashes, snow that lies, fog that parts around the pointer, and a storm whose lightning is a wire. You say what the weather is.',
  code: '<DotWeather weather="rain" night>\n  <h2>Port Ellery, 14°</h2>\n</DotWeather>',
  Demo: DotWeatherDemo,
} satisfies Demo
