import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { OrgChart, type OrgPerson } from '.'

const team: OrgPerson[] = [
  { id: 'amara', name: 'Amara Okonjo-Bell', role: 'Runs the bakery' },
  { id: 'tomasz', name: 'Tomasz Wierzba', role: 'Ovens and bread', manager: 'amara' },
  { id: 'leilani', name: 'Leilani Kahue', role: 'Shops', manager: 'amara' },
  { id: 'farid', name: 'Farid Daneshvar', role: 'Money and people', manager: 'amara' },
  { id: 'ines', name: 'Inês Carvalhal', role: 'Night shift', manager: 'tomasz' },
  { id: 'bao', name: 'Bảo Trân', role: 'Sourdough', manager: 'tomasz' },
  { id: 'sigrun', name: 'Sigrún Hallsdóttir', role: 'Cakes', manager: 'tomasz' },
  { id: 'kwame', name: 'Kwame Asantewa', role: 'Harbour shop', manager: 'leilani' },
  {
    id: 'maria',
    name: 'María Fernanda de los Ángeles Quispe Huamán',
    role: 'Station shop, and everything that is sold on the platforms',
    manager: 'leilani',
  },
  { id: 'jun', name: '순이 배', role: 'Wages', manager: 'farid' },
  { id: 'noor', name: 'Noor', manager: 'farid' },
  { id: 'pavel', name: 'Pavel Horáček', role: 'Ovens', manager: 'ines' },
  { id: 'aiyana', name: 'Aiyana Redfeather', role: 'Dough', manager: 'ines' },
  { id: 'rohan', name: 'Rohan Vaidyar', role: 'Counter', manager: 'kwame' },
  { id: 'yusuf', name: 'Yusuf Karadeniz', role: 'Counter', manager: 'kwame' },
]

const first = ['Ayo', 'Mei', 'Lars', 'Zahra', 'Diego', 'Anjali', 'Piotr', 'Hana', 'Tane', 'Chloé']
const last = ['Adeyinka', 'Lindqvist', 'Moreau', 'Tanaka', 'Rahimi', 'Pillai', 'Novák', 'Ngata']
const person = (i: number): Pick<OrgPerson, 'id' | 'name'> => ({
  id: `p${i}`,
  name: `${first[i % first.length]} ${last[(i * 3 + Math.floor(i / 10)) % last.length]}`,
})
const crew: OrgPerson[] = [
  { id: 'lead', name: 'Oluwaseun Brandt', role: 'Leads the crew' },
  ...Array.from({ length: 12 }, (_, i) => ({
    ...person(i),
    role: i % 3 ? 'Rigger' : 'Sound and light',
    manager: 'lead',
  })),
]
const company: OrgPerson[] = Array.from({ length: 500 }, (_, i) => ({
  ...person(i),
  role: i === 0 ? 'Runs the company' : i < 9 ? `Region ${i}` : i < 73 ? 'Team lead' : 'Engineer',
  manager: i === 0 ? null : `p${Math.floor((i - 1) / 8)}`,
}))

const views = { team, 'one crew of 12': crew, '500 people': company, nobody: [] }
type View = keyof typeof views
const names: View[] = ['team', 'one crew of 12', '500 people', 'nobody']

function Team() {
  const [view, setView] = useState<View>('team')
  return (
    <div style={{ display: 'grid', gap: 24, width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={names.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <OrgChart
        key={view}
        label="who works with whom"
        people={views[view]}
        defaultSelected={view === 'team' ? 'aiyana' : null}
      />
    </div>
  )
}

export default {
  title: 'OrgChart',
  order: 93.5,
  wide: true,
  note: 'A list of people as a tree. It is as wide as the page and no wider: large teams stand in columns, and on a phone it is a list. The way to the chosen person is lit.',
  code: `<OrgChart label="who works with whom" onSelect={open} people={[
  { id: 'amara', name: 'Amara Okonjo-Bell', role: 'Runs the bakery' },
  { id: 'tomasz', name: 'Tomasz Wierzba', role: 'Ovens and bread', manager: 'amara' },
]} />`,
  Demo: Team,
} satisfies Demo
