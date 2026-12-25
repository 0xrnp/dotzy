import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { PromptInput } from '../prompt-input'
import { type ModelOption, ModelPicker } from '.'

// Invented models, with invented prices.
const models: ModelOption[] = [
  {
    id: 'heron-large',
    name: 'Heron Large',
    group: 'Lakeside',
    goodAt: 'Long work with many steps, and code',
    context: 1_000_000,
    price: { input: 4, output: 20 },
  },
  {
    id: 'heron-small',
    name: 'Heron Small',
    group: 'Lakeside',
    goodAt: 'Quick answers, sorting, short texts',
    context: 200_000,
    price: { input: 0.25, output: 1.2 },
  },
  {
    id: 'heron-preview',
    name: 'Heron Next',
    group: 'Lakeside',
    goodAt: 'Pictures and drawings',
    context: 400_000,
    unavailable: 'Ask your admin to turn on previews',
  },
  {
    id: 'cobalt-3',
    name: 'Cobalt 3',
    group: 'Mill Street Lab',
    goodAt: 'Careful with numbers and tables',
    context: 256_000,
    price: { input: 2, output: 8 },
  },
  {
    id: 'cobalt-3-think',
    name: 'Cobalt 3, thinking longer',
    group: 'Mill Street Lab',
    goodAt: 'Proofs, plans, hard bugs',
    context: 256_000,
    price: { input: 6, output: 24 },
    unavailable: 'Over the budget for this month',
  },
  {
    id: 'pebble',
    name: 'Pebble 8B',
    group: 'On this computer',
    goodAt: 'Works without a connection',
    context: 32_000,
    price: { input: 0, output: 0 },
  },
  { id: 'pebble-old', name: 'Pebble 3B', group: 'On this computer', context: 8000 },
]

function ModelPickerDemo() {
  const [model, setModel] = useState('heron-large')
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <ModelPicker label="Model for reviews" models={models} defaultValue="cobalt-3" />
      <PromptInput
        label="Message"
        placeholder="Ask about the build"
        onSubmit={() => {}}
        actions={<ModelPicker hideLabel models={models} value={model} onValueChange={setModel} />}
      />
    </div>
  )
}

export default {
  title: 'ModelPicker',
  order: 105.3,
  note: 'What each model is good at, holds and costs. One that cannot be used says why.',
  code: '<ModelPicker models={models} value={model} onValueChange={setModel} />',
  Demo: ModelPickerDemo,
} satisfies Demo
