import type { Demo } from '../../site/demo'
import { Gallery, type GalleryPicture } from '.'
import { scene } from './scene'

const night = { sky: '#10131f', light: '#f1e3c4', land: '#7f8fc7' }
const dawn = { sky: '#2a1a24', light: '#ffd0a8', land: '#d98a92' }
const noon = { sky: '#e9e4d6', light: '#c9853c', land: '#4e6f63' }

const pictures: GalleryPicture[] = [
  {
    width: 1200,
    height: 800,
    src: scene({ ...night, width: 1200, height: 800, sun: [0.74, 0.26], seed: 1 }),
    alt: 'A full moon over three ridges',
    caption: 'The first clear night. The far ridge is eleven kilometres away.',
  },
  {
    width: 700,
    height: 1000,
    src: scene({ ...dawn, width: 700, height: 1000, sun: [0.4, 0.42], seed: 2.2 }),
    alt: 'The sun rising in a narrow valley',
    caption: 'Ten minutes later the light had reached the camp.',
  },
  {
    width: 1600,
    height: 700,
    src: scene({ ...noon, width: 1600, height: 700, sun: [0.2, 0.3], seed: 3.1 }),
    alt: 'Low hills under a pale sky at noon',
  },
  {
    width: 1000,
    height: 1000,
    src: scene({ ...night, width: 1000, height: 1000, sun: [0.3, 0.2], seed: 4.4 }),
    alt: 'The moon, low and small, before midnight',
    caption:
      'Taken with the lens cap half on, which is why the left side is darker. I kept it because it is the only one where you can see the path that we lost on the way down.',
  },
  {
    width: 1200,
    height: 800,
    src: scene({ ...dawn, width: 1200, height: 800, sun: [0.55, 0.35], seed: 5.3 }),
    alt: 'The second sunrise, with cloud on the ridge',
    caption: 'The second morning.',
  },
  {
    width: 1200,
    height: 900,
    src: scene({ ...noon, width: 1200, height: 900, sun: [0.8, 0.22], seed: 6.2 }),
    alt: 'The way home, over the last hills',
    caption: 'The way home.',
  },
]

export default {
  title: 'Gallery',
  order: 122,
  wide: true,
  note: 'Even rows that keep their shape while pictures load. Press one, then swipe or use the arrow keys.',
  code: '<Gallery pictures={[{ src, alt, width: 1200, height: 800, caption: "The first clear night." }]} />',
  Demo: () => <Gallery label="Three days in the hills" pictures={pictures} />,
} satisfies Demo
