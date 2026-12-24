import type { Demo } from '../../site/demo'
import { Accordion } from '.'

const questions = [
  {
    value: 'restart',
    title: 'What happens on a restart?',
    content: 'Traffic drains first, then each copy restarts in turn. Nothing is dropped.',
  },
  {
    value: 'logs',
    title: 'Where do the logs go, and for how long are they kept before someone has to ask?',
    content: 'Thirty days in the log store. Older lines are kept in cold storage for a year.',
  },
  { value: 'region', title: 'Moving regions', content: 'Not open yet.', disabled: true },
]

function AccordionDemo() {
  return (
    <>
      <Accordion items={questions} defaultValue={['restart']} />
      <Accordion multiple items={questions} />
      <Accordion
        items={[
          {
            value: 'more',
            title: 'Advanced settings',
            content: 'One item is a plain collapsible section.',
          },
        ]}
      />
    </>
  )
}

export default {
  title: 'Accordion',
  order: 60,
  note: 'Sections that open. The wire under an open one lights, and page search finds closed text. One item makes a collapsible.',
  code: '<Accordion items={[{ value: "a", title: "Question", content: "Answer" }]} />',
  Demo: AccordionDemo,
} satisfies Demo
