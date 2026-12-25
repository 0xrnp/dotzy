import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Markdown } from '../markdown'
import { Editor } from '.'

const NOTE = `## Spring repairs at the boathouse

The *Marigold* comes out of the water on **Monday**. See the [plan](#plan) before then.

- [x] Order the oak
- [ ] Ask Ines about the winch

> [!WARNING]
> The slip is wet until noon.

| Part | Who |
| --- | --- |
| Keel | Tomas |
| Rudder | Ines |

\`\`\`sh
tide --on monday
\`\`\`
`

/** Stands for an upload: the picture stays in this tab. */
const keep = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    setTimeout(() => (file.size > 2_000_000 ? reject(new Error('Too large')) : resolve(url)), 900)
  })

function EditorDemo() {
  const [text, setText] = useState(NOTE)
  const [sent, setSent] = useState<string>()
  return (
    <>
      <Editor
        label="Note to the crew"
        description="Type # for a heading, - for a list, or / for the blocks. Drop a picture in."
        value={text}
        onValueChange={setText}
        images={(url) => url.startsWith('blob:') || url.startsWith('/')}
        onPictureAdd={keep}
      />
      <details>
        <summary>The Markdown it gives</summary>
        <pre style={{ whiteSpace: 'pre-wrap' }}>{text}</pre>
      </details>
      <form
        style={{ width: '100%' }}
        onSubmit={(event) => {
          event.preventDefault()
          setSent(String(new FormData(event.currentTarget).get('reply')))
        }}
      >
        <Editor
          label="Reply"
          name="reply"
          description="Sent with the form, and emptied by its reset."
          error={sent === '' ? 'Write something first' : undefined}
        />
        <Button type="submit">send</Button>{' '}
        <Button type="reset" variant="quiet" onClick={() => setSent(undefined)}>
          start over
        </Button>
      </form>
      {sent ? <Markdown>{sent}</Markdown> : null}
      <Editor label="Signed off" readOnly defaultValue="Checked by **Ines** on Friday." />
      <Editor label="Closed" disabled defaultValue="Nobody can write here now." />
    </>
  )
}

export default {
  title: 'Editor',
  order: 121.7,
  note: 'Write with formatting, and get Markdown. It looks as Markdown will show it.',
  wide: true,
  Demo: EditorDemo,
  code: `<Editor label="Note" defaultValue="## Plan" onValueChange={save} />`,
} satisfies Demo
