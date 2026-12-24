import type { Demo } from '../../site/demo'
import { type Frame, Player, useFrame } from '.'

/** Frames can hold anything a picture of your own needs, beside the caption. */
interface CodeFrame extends Frame {
  /** The line that runs in this step, from 0. */
  line: number
  a: number
  b: number
}

const code = ['while (b !== 0) {', '  const rest = a % b', '  a = b', '  b = rest', '}', 'return a']

/** Euclid's algorithm for the greatest common divisor. */
export function divisorFrames(first: number, second: number): CodeFrame[] {
  let [a, b] = [first, second]
  const frames: CodeFrame[] = [
    {
      caption: `What is the largest number that divides ${a} and ${b}? \`b\` is not 0, so go in.`,
      line: 0,
      a,
      b,
    },
  ]
  while (b !== 0) {
    const rest = a % b
    frames.push({
      caption: `${a} divided by ${b} leaves ${rest}. Whatever divides ${a} and ${b} also divides ${rest}.`,
      line: 1,
      a,
      b,
    })
    a = b
    b = rest
    frames.push({
      caption: `So ask the same question about the smaller numbers ${a} and ${b}.`,
      line: 3,
      a,
      b,
    })
  }
  frames.push({
    caption: `Every number divides 0, so the answer is ${a}.`,
    line: 5,
    a,
    b,
  })
  return frames
}

/** A picture of your own. `useFrame` gives it the step of the player around it. */
function CodeWalk({ frames }: { frames: readonly CodeFrame[] }) {
  const { frame } = useFrame(frames)
  if (!frame) return null
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 40px' }}>
      <ol style={{ margin: 0, paddingLeft: '2em', fontFamily: 'var(--dw-font-code)' }}>
        {code.map((text, i) => (
          <li
            key={text}
            aria-current={i === frame.line ? 'step' : undefined}
            style={{
              padding: '1px 10px',
              whiteSpace: 'pre',
              color: i === frame.line ? 'var(--dw-ink)' : 'var(--dw-quiet)',
              boxShadow: i === frame.line ? 'inset 3px 0 var(--dw-accent)' : 'none',
            }}
          >
            {text}
          </li>
        ))}
      </ol>
      <p style={{ margin: 0, fontFamily: 'var(--dw-font-code)' }}>
        a = {frame.a}
        <br />b = {frame.b}
      </p>
    </div>
  )
}

const frames = divisorFrames(48, 18)

function PlayerDemo() {
  return (
    <Player frames={frames} label="Greatest common divisor">
      <CodeWalk frames={frames} />
    </Player>
  )
}

export default {
  title: 'Player',
  order: 110,
  note: 'Play, step back, or drag through an explanation. It drives the pictures below, and any picture of your own.',
  code: '<Player frames={frames}><MyPicture frames={frames} /></Player>',
  Demo: PlayerDemo,
} satisfies Demo
