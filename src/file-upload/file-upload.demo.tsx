import type { Demo } from '../../site/demo'
import { FileUpload, type UploadTask } from '.'

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    })
  })

const tried = new WeakSet<File>()

async function send(file: File, { signal, report }: UploadTask) {
  // A name with "fail" in it breaks on the first try.
  const breaks = file.name.includes('fail') && !tried.has(file)
  tried.add(file)
  for (let i = 1; i <= 20; i++) {
    await wait(220, signal)
    report(i / 20)
    if (breaks && i === 9) throw new Error('The connection dropped')
  }
}

function FileUploadDemo() {
  return (
    <>
      <FileUpload
        label="Documents"
        description="PDF or images, up to 5 MB each, 6 files. A name with fail in it breaks once."
        accept=".pdf,image/*"
        maxSize={5_000_000}
        maxFiles={6}
        multiple
        upload={send}
        onUploadError={() => {}}
      />
      <FileUpload label="Not available" upload={send} disabled />
      <FileUpload label="Signed contract" error="Add the signed contract to go on." upload={send} />
    </>
  )
}

export default {
  title: 'FileUpload',
  order: 52,
  note: 'Each file has its own wire. Three upload at a time, and each can be cancelled or retried.',
  code: '<FileUpload label="Documents" upload={send} accept=".pdf" multiple />',
  Demo: FileUploadDemo,
} satisfies Demo
