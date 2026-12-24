import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Combobox, type ComboboxOption } from '.'

const repos = Array.from({ length: 1000 }, (_, i) => ({
  value: `repo-${i + 1}`,
  label: `service ${i + 1}`,
}))
const labels = ['bug', 'docs', 'performance', 'security'].map((value) => ({ value, label: value }))
const people = ['Asha', 'Bilal', 'Chen', 'Dara', 'Emil', 'Farah'].map((name) => ({
  value: name.toLowerCase(),
  label: `${name}, on call this month`,
}))

function Search() {
  const [found, setFound] = useState<ComboboxOption[]>(people)
  const [loading, setLoading] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const search = (query: string) => {
    clearTimeout(timer.current)
    setLoading(true)
    timer.current = setTimeout(() => {
      setFound(people.filter((p) => p.label.toLowerCase().includes(query.toLowerCase())))
      setLoading(false)
    }, 700)
  }
  return (
    <Combobox
      label="Reviewers, searched on a server"
      multiple
      options={found}
      loading={loading}
      onQueryChange={search}
      placeholder="Search people"
      emptyText="Nobody by that name"
    />
  )
}

function ComboboxDemo() {
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <Combobox label="Service, one of a thousand" options={repos} placeholder="Type to narrow" />
      <Combobox label="Labels" multiple allowNew options={labels} defaultValue={['bug']} />
      <Search />
      <Combobox label="Archive" options={[]} emptyText="Nothing archived yet" />
      <Combobox label="Owner" options={people} defaultValue="asha" disabled />
    </div>
  )
}

export default {
  title: 'Combobox',
  order: 19,
  note: 'A list you can type into. It takes several, waits for a server, or accepts something new.',
  code: '<Combobox label="Labels" multiple allowNew options={labels} />',
  Demo: ComboboxDemo,
} satisfies Demo
