import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Rating } from '.'

const meaning = ['not for me', 'fine once', 'worth it', 'very good', 'changed how I cook']

function RatingDemo() {
  const [stars, setStars] = useState<number | null>(3)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 28px' }}>
        <Rating label="The Long Simmer" value={4.6} readOnly />
        <Rating label="Bread Without Fear" value={2.5} readOnly />
      </div>
      <Rating
        label="how was this book?"
        value={stars}
        onValueChange={setStars}
        names={meaning}
        clearable
        description="Press the same star again to take it back."
      />
      <Rating label="binding and paper" required error="Choose a star first." />
      <Rating label="your review from last year" defaultValue={4} disabled />
    </div>
  )
}

export default {
  title: 'Rating',
  order: 28.1,
  note: 'Stars made of dots. Whole ones to choose, halves to show.',
  code: '<Rating label="how was it?" value={stars} onValueChange={setStars} />',
  Demo: RatingDemo,
} satisfies Demo
