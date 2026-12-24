import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { type Plan, Pricing } from '.'

const plans: Plan[] = [
  {
    name: 'Notebook',
    summary: 'For one person who writes things down.',
    price: 0,
    includes: ['One notebook', 'Seven days of history', 'Export at any time'],
    action: <Button variant="quiet">Start writing</Button>,
  },
  {
    name: 'Desk',
    summary: 'For work that other people have to be able to find again.',
    price: { month: 12, year: 120 },
    includes: [
      'As many notebooks as you like',
      'A year of history',
      'Up to ten people, each with a page of their own',
      'Search through pictures and handwriting',
    ],
    action: <Button>Try it for a month</Button>,
    recommended: true,
  },
  {
    name: 'Archive',
    summary: 'For keeping everything.',
    price: { month: 49.5, year: 495 },
    includes: ['All of Desk', 'History without an end', 'A copy in a second place'],
    action: <Button variant="quiet">Talk to us</Button>,
  },
]

export default {
  title: 'Pricing',
  order: 136.3,
  wide: true,
  note: 'Prices are numbers with a currency. Switch to a year: the digits roll, and nothing else moves.',
  code: '<Pricing currency="EUR" periods={[{ value: "month", label: "Monthly", per: "a month" }, …]} plans={[{ name: "Desk", price: { month: 12, year: 120 }, includes, action }]} />',
  Demo: () => (
    <Pricing
      currency="EUR"
      periods={[
        { value: 'month', label: 'Monthly', per: 'a month' },
        { value: 'year', label: 'Yearly', per: 'a year, two months of it free' },
      ]}
      plans={plans}
    />
  ),
} satisfies Demo
