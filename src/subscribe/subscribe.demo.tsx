import type { Demo } from '../../site/demo'
import { Subscribe } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let tries = 0
async function subscribe() {
  await wait(1600)
  if (tries++ % 2 === 0) throw new Error('No answer')
}

export default {
  title: 'Subscribe',
  order: 136.1,
  note: 'One field and one button. The first try here fails, and what you typed stays. Before scripts load it is a plain form.',
  code: '<Subscribe action="/subscribe" onSubscribe={(email, { signal }) => join(email, signal)} />',
  Demo: () => (
    <Subscribe
      label="New posts by mail"
      description="One when I finish something, so about ten a year."
      consent={
        <>
          I keep your address for this and nothing else, and <a href="#privacy">delete it</a> when
          you leave.
        </>
      }
      onSubscribe={subscribe}
    />
  ),
} satisfies Demo
