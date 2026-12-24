import type { Demo } from '../../site/demo'
import { Avatar, AvatarGroup, type AvatarPerson } from '.'

const picture = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="#789" d="M0 0h8v8H0z"/><circle fill="#eee" cx="4" cy="4" r="2"/></svg>',
)}`

const people: AvatarPerson[] = [
  { name: 'Pixel Teapot', signal: 'live' },
  { name: 'Captain Noodle', signal: 'open' },
  { name: 'Zed', signal: 'busy' },
  { name: 'परी लोक', signal: 'strained' },
  { name: '月兔' },
  { name: 'Moss Lantern' },
]

function AvatarDemo() {
  return (
    <>
      <Avatar name="Pixel Teapot" signal="live" />
      <Avatar name="Robot Drawing" src={picture} />
      <Avatar name="Broken Picture" src="data:image/png;base64,AAAA" />
      <Avatar name="Quill" size={28} />
      <Avatar name="Комета Ежова" size={56} signal="failed" />
      <AvatarGroup aria-label="people in this room" people={people} max={4} />
    </>
  )
}

export default {
  title: 'Avatar',
  order: 75,
  note: 'Initials when there is no picture. Presence is a wire under the face.',
  code: '<Avatar name="Pixel Teapot" signal="live" />\n<AvatarGroup people={people} max={4} />',
  Demo: AvatarDemo,
} satisfies Demo
