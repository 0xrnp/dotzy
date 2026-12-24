import type { Demo } from '../../site/demo'
import { Quiz, Reveal } from '.'

function QuizDemo() {
  return (
    <div style={{ display: 'grid', gap: 28, width: '100%', minWidth: 0, maxWidth: '42rem' }}>
      <Quiz
        question="The record is appended but not yet synced, and the power goes out. What is true after restart?"
        options={[
          {
            id: 'sure',
            label: 'The change is there',
            explanation: 'Without a sync the record may only have been in memory.',
          },
          {
            id: 'maybe',
            label: 'It may or may not be there',
            correct: true,
            explanation:
              'The system may have written it out by itself. Nobody was told it was saved, so both outcomes are allowed.',
          },
          {
            id: 'gone',
            label: 'It is certainly gone',
            explanation: 'The system writes memory to disk whenever it likes, so it can survive.',
          },
        ]}
      />
      <Reveal prompt="Think first: why is replaying a record twice harmless here?">
        <p>
          A record says "set acct to 90", not "take 10 from acct". Setting it again changes nothing,
          so recovery can crash and start over.
        </p>
      </Reveal>
      <Quiz question="A question still being written" options={[]} />
    </div>
  )
}

export default {
  title: 'Quiz, Reveal',
  order: 127,
  wide: true,
  note: 'Answer, then read why. Nothing is stored or scored unless the app asks.',
  code: '<Quiz question="…" options={[{ id, label, correct, explanation }]} />',
  Demo: QuizDemo,
} satisfies Demo
