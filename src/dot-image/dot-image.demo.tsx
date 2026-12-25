import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl } from '../toggle'
import { DotImage } from '.'

type Pen = CanvasRenderingContext2D

function paint(width: number, height: number, draw: (pen: Pen) => void): string | undefined {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')
  if (!pen) return undefined
  draw(pen)
  return canvas.toDataURL()
}

const blend = (pen: Pen, box: [number, number, number, number], stops: [number, string][]) => {
  const gradient = pen.createLinearGradient(...box)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  return gradient
}
const glow = (pen: Pen, x: number, y: number, size: number, stops: [number, string][]) => {
  const gradient = pen.createRadialGradient(x, y, 0, x, y, size)
  for (const [at, color] of stops) gradient.addColorStop(at, color)
  return gradient
}

/** Hills in the evening, with a moon over a lake. */
function hills(pen: Pen) {
  pen.fillStyle = blend(
    pen,
    [0, 0, 0, 520],
    [
      [0, '#101a3e'],
      [0.45, '#5a3f7c'],
      [0.75, '#d9745f'],
      [1, '#f7c37c'],
    ],
  )
  pen.fillRect(0, 0, 1200, 800)
  pen.fillStyle = glow(pen, 860, 190, 330, [
    [0, 'rgb(255 240 210 / 0.75)'],
    [0.3, 'rgb(255 220 190 / 0.22)'],
    [1, 'rgb(255 220 190 / 0)'],
  ])
  pen.fillRect(0, 0, 1200, 800)
  pen.fillStyle = '#fff4da'
  pen.beginPath()
  pen.arc(860, 190, 74, 0, 7)
  pen.fill()
  pen.fillStyle = 'rgb(205 180 160 / 0.5)'
  for (const [x, y, r] of [
    [838, 172, 17],
    [884, 206, 23],
    [868, 150, 9],
  ] as const) {
    pen.beginPath()
    pen.arc(x, y, r, 0, 7)
    pen.fill()
  }
  const ridge = (base: number, tall: number, bend: number, color: string) => {
    pen.fillStyle = color
    pen.beginPath()
    pen.moveTo(0, 800)
    for (let x = 0; x <= 1200; x += 6) {
      const y = Math.sin(x / bend) * tall + Math.sin(x / (bend * 0.37) + 1.3) * tall * 0.34
      pen.lineTo(x, base - y)
    }
    pen.lineTo(1200, 800)
    pen.fill()
  }
  ridge(470, 72, 170, '#8d4a68')
  ridge(530, 58, 120, '#4c2f57')
  pen.fillStyle = blend(
    pen,
    [0, 590, 0, 800],
    [
      [0, '#e8946a'],
      [0.4, '#7a4a78'],
      [1, '#1d2148'],
    ],
  )
  pen.fillRect(0, 590, 1200, 210)
  pen.fillStyle = 'rgb(255 238 205 / 0.8)'
  for (let i = 0; i < 13; i++) {
    const wide = 92 - i * 5 + (i % 3) * 22
    pen.fillRect(860 - wide / 2 + ((i * 37) % 23) - 11, 604 + i * 14, wide, 5)
  }
  ridge(640, 40, 84, '#150f24')
  pen.fillStyle = '#150f24'
  for (const [x, tall] of [
    [150, 190],
    [205, 140],
    [262, 215],
    [318, 120],
  ] as const) {
    for (let k = 0; k < 5; k++) {
      const top = 660 - tall + k * tall * 0.17
      const half = 13 + k * 9
      pen.beginPath()
      pen.moveTo(x, top)
      pen.lineTo(x + half, top + tall * 0.27)
      pen.lineTo(x - half, top + tall * 0.27)
      pen.fill()
    }
  }
}

/** A face that nobody has, lit from the left. */
function face(pen: Pen) {
  pen.fillStyle = blend(
    pen,
    [0, 0, 700, 800],
    [
      [0, '#27566b'],
      [1, '#0b1a28'],
    ],
  )
  pen.fillRect(0, 0, 700, 800)
  const oval = (
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string | CanvasGradient,
    turn = 0,
  ) => {
    pen.fillStyle = fill
    pen.beginPath()
    pen.ellipse(x, y, w, h, turn, 0, 7)
    pen.fill()
  }
  // Hair behind, shoulders, neck.
  oval(352, 300, 215, 245, '#1b0f14')
  pen.fillStyle = '#1b0f14'
  pen.fillRect(140, 300, 424, 250)
  pen.fillStyle = blend(
    pen,
    [60, 0, 640, 0],
    [
      [0, '#e9b44a'],
      [0.5, '#b8722c'],
      [1, '#4d2614'],
    ],
  )
  pen.beginPath()
  pen.moveTo(40, 800)
  pen.bezierCurveTo(60, 640, 200, 628, 350, 622)
  pen.bezierCurveTo(500, 628, 640, 640, 660, 800)
  pen.fill()
  pen.fillStyle = blend(
    pen,
    [270, 0, 440, 0],
    [
      [0, '#c98a63'],
      [1, '#58291f'],
    ],
  )
  pen.fillRect(282, 500, 140, 140)
  oval(352, 640, 72, 30, '#a5613f')
  const skin = glow(pen, 268, 300, 400, [
    [0, '#ffdcb8'],
    [0.42, '#dfa077'],
    [0.75, '#8f4d38'],
    [1, '#3b1a18'],
  ])
  oval(350, 365, 152, 205, skin)
  // Fringe.
  pen.fillStyle = '#1b0f14'
  pen.beginPath()
  pen.moveTo(180, 350)
  pen.bezierCurveTo(170, 130, 330, 110, 400, 140)
  pen.bezierCurveTo(520, 160, 540, 260, 520, 370)
  pen.bezierCurveTo(490, 270, 430, 240, 372, 226)
  pen.bezierCurveTo(300, 250, 220, 260, 180, 350)
  pen.fill()
  for (const [x, dim] of [
    [286, 0],
    [418, 1],
  ] as const) {
    oval(x, 356, 33, 17, dim ? '#d9c3b2' : '#fff6ea')
    oval(x + 4, 356, 15, 16, '#2a1712')
    oval(x - 1, 350, 4.5, 4.5, '#ffffff')
    pen.strokeStyle = '#1b0f14'
    pen.lineCap = 'round'
    pen.lineWidth = 6
    pen.beginPath()
    pen.ellipse(x, 360, 36, 24, 0, Math.PI * 1.08, Math.PI * 1.92)
    pen.stroke()
    pen.lineWidth = 12
    pen.beginPath()
    pen.ellipse(x, 336, 42, 24, 0, Math.PI * 1.15, Math.PI * 1.85)
    pen.stroke()
  }
  pen.fillStyle = 'rgb(90 40 30 / 0.55)'
  pen.beginPath()
  pen.moveTo(356, 350)
  pen.quadraticCurveTo(392, 436, 380, 446)
  pen.quadraticCurveTo(360, 458, 336, 446)
  pen.quadraticCurveTo(362, 436, 356, 350)
  pen.fill()
  oval(332, 438, 11, 8, 'rgb(255 232 208 / 0.7)')
  pen.fillStyle = '#a2353a'
  pen.beginPath()
  pen.moveTo(296, 496)
  pen.quadraticCurveTo(330, 480, 351, 489)
  pen.quadraticCurveTo(374, 480, 406, 496)
  pen.quadraticCurveTo(352, 546, 296, 496)
  pen.fill()
  pen.strokeStyle = '#4a1218'
  pen.lineWidth = 4
  pen.beginPath()
  pen.moveTo(298, 497)
  pen.quadraticCurveTo(352, 510, 404, 497)
  pen.stroke()
  // An earring that catches the light.
  oval(196, 470, 13, 13, '#ffe9a6')
}

const colors = ['theme', 'own', 'good'] as const

function DotImageDemo() {
  // Drawn here instead of loaded, and only a browser can draw.
  const [pictures, setPictures] = useState<{
    hills?: string | undefined
    face?: string | undefined
  }>({})
  useEffect(() => {
    setPictures({ hills: paint(1200, 800, hills), face: paint(700, 800, face) })
  }, [])
  const [color, setColor] = useState<(typeof colors)[number]>('own')
  const tone = color === 'theme' ? undefined : color
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 32, alignItems: 'end' }}>
        <figure style={{ flex: '3 1 460px', minWidth: 0, margin: 0 }}>
          <div style={{ aspectRatio: '3 / 2' }}>
            {pictures.hills ? (
              <DotImage
                src={pictures.hills}
                alt="Hills in the evening, with a full moon over a lake"
                width={1200}
                height={800}
                columns={110}
                color={tone}
              />
            ) : null}
          </div>
          <figcaption style={{ marginTop: 8 }}>Point at the lake.</figcaption>
        </figure>
        <figure style={{ flex: '1 1 260px', minWidth: 0, margin: 0 }}>
          <div style={{ aspectRatio: '7 / 8' }}>
            {pictures.face ? (
              <DotImage
                src={pictures.face}
                alt="A face lit from the left, in a yellow jacket"
                width={700}
                height={800}
                columns={56}
                color={tone}
                reveal="press"
              />
            ) : null}
          </div>
          <figcaption style={{ marginTop: 8 }}>Press the portrait.</figcaption>
        </figure>
      </div>
      <SegmentedControl
        label="colour of the dots"
        options={colors.map((value) => ({ value, label: value }))}
        value={color}
        onValueChange={setColor}
        style={{ maxWidth: 420 }}
      />
    </div>
  )
}

export default {
  title: 'DotImage',
  order: 141,
  wide: true,
  note: 'A picture made of dots, in one colour or its own. Point at it and the real picture comes through. Without scripts it is a plain picture.',
  code: '<DotImage src="/me.jpg" alt="Me on a boat" color="own" reveal="press" />',
  Demo: DotImageDemo,
} satisfies Demo
