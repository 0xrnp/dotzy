import type { Demo } from '../../site/demo'
import { JsonView } from '.'

const names = ['Heron', 'Marguerite', 'Old Tom', 'Sprat', 'Second Wind', 'Plover']
const harbour = {
  harbour: 'Lower Quay',
  open: true,
  depth: 4.5,
  warden: { name: 'Ines Roe', 'spare key': 'under the third barrel', dog: null },
  notice:
    'Boats that come in after dark tie up at the outer wall and move in the morning. Please keep the ladder free, because the ferry uses it at six. Whoever takes the last coffee makes the next pot, and whoever breaks the pot buys a new one from Tobiah, who has a cellar full of them and will tell you about each. The bell is for fog only.',
  boats: Array.from({ length: 1250 }, (_, i) => ({
    id: i + 1,
    name: `${names[(i * 7) % names.length]} ${i + 1}`,
    berth: `${'ABCDEF'[i % 6]}${(i % 40) + 1}`,
    length: 6 + ((i * 13) % 90) / 10,
    paid: i % 9 !== 0,
    crew: ['Ada', 'Bo', 'Cyr'].slice(0, (i % 3) + 1),
  })),
}

function JsonViewDemo() {
  return <JsonView label="harbour" value={harbour} />
}

export default {
  title: 'JsonView',
  order: 104,
  note: '11,000 values to fold, search and copy from. Long lists and long texts are cut, and a search looks inside what is closed.',
  code: '<JsonView label="harbour" value={JSON.parse(text)} />',
  Demo: JsonViewDemo,
} satisfies Demo
