import { type CSSProperties, useState } from 'react'
import type { Demo } from '../../site/demo'
import { scene } from '../gallery/scene'
import { type CropArea, cropStyle, ImageCrop } from '.'

const bay = scene({
  width: 1200,
  height: 800,
  sky: '#13202b',
  light: '#f0c987',
  land: '#5f8f86',
  sun: [0.68, 0.3],
  seed: 3,
})
const ridge = scene({
  width: 2400,
  height: 600,
  sky: '#ece4d4',
  light: '#c8553d',
  land: '#45616f',
  sun: [0.3, 0.35],
  seed: 8,
})

/** The picture as it is, of which CSS shows one part. */
function Avatar({ area, size }: { area: CropArea | null; size: number }) {
  const circle: CSSProperties = {
    position: 'relative',
    overflow: 'hidden',
    flex: 'none',
    width: size,
    height: size,
    borderRadius: '50%',
  }
  return (
    <span style={circle}>
      <img src={bay} alt="" style={cropStyle(area)} />
    </span>
  )
}

function ImageCropDemo() {
  const [area, setArea] = useState<CropArea | null>(null)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18, width: '100%' }}>
      <div>
        <ImageCrop
          label="picture of the sailing club"
          src={bay}
          alt="The moon over a bay with hills"
          description="At least 200 pixels wide. Drag it, or use the arrow keys."
          aspect={1}
          round
          minSize={200}
          value={area}
          onValueChange={setArea}
        />
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 6 }}>
          <Avatar area={area} size={96} />
          <Avatar area={area} size={48} />
          <Avatar area={area} size={28} />
          <span>as others see it</span>
        </div>
      </div>
      <ImageCrop
        label="head of the newsletter"
        src={ridge}
        alt="The sun over a long ridge"
        aspect={3}
        defaultValue={{ x: 0.12, y: 0.1, width: 0.6, height: 0.8 }}
        error="The bottom of this part is too dark to write on."
      />
      <ImageCrop label="last year's cover" src={bay} alt="The same bay" disabled />
      <ImageCrop label="scan of the poster" src="data:image/png;base64,none" alt="A poster" />
    </div>
  )
}

export default {
  title: 'ImageCrop',
  order: 52.8,
  note: 'Choose a part of a picture. The value is four shares of it, so the picture stays as it is.',
  code: `<ImageCrop label="your picture" src={url} alt="" aspect={1} round value={area} onValueChange={setArea} />

<img src={url} alt="" style={cropStyle(area)} />`,
  Demo: ImageCropDemo,
} satisfies Demo
