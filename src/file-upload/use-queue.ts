import { useEffect, useRef, useState } from 'react'

export interface UploadTask {
  /** Aborts on cancel, on remove and when the component is removed. */
  signal: AbortSignal
  /** Reports progress from 0 to 1, when the length is known. */
  report: (progress: number) => void
}

export type UploadStatus = 'queued' | 'uploading' | 'done' | 'failed' | 'cancelled'

export interface UploadEntry {
  id: number
  file: File
  status: UploadStatus
  progress?: number | undefined
  /** What `upload` resolved with. */
  result?: unknown
}

export type Upload = (file: File, task: UploadTask) => Promise<unknown>

const AT_ONCE = 3

export function useQueue(upload: Upload, settled: (entry: UploadEntry, error?: unknown) => void) {
  const [entries, setEntries] = useState<UploadEntry[]>([])
  const running = useRef(new Map<number, AbortController>())
  const nextId = useRef(0)

  const patch = (id: number, change: Partial<UploadEntry>) =>
    setEntries((all) => all.map((entry) => (entry.id === id ? { ...entry, ...change } : entry)))

  const stop = (id: number) => {
    running.current.get(id)?.abort()
    running.current.delete(id)
  }

  const start = async (entry: UploadEntry) => {
    const controller = new AbortController()
    running.current.set(entry.id, controller)
    patch(entry.id, { status: 'uploading', progress: undefined })
    // A stopped or restarted upload must not write over what came after it.
    const current = () => running.current.get(entry.id) === controller
    let change: Partial<UploadEntry>
    let failure: unknown
    try {
      const result = await upload(entry.file, {
        signal: controller.signal,
        report: (progress) => {
          if (current()) patch(entry.id, { progress })
        },
      })
      change = { status: 'done', result }
    } catch (error) {
      failure = error
      change = { status: 'failed' }
    }
    if (!current()) return
    running.current.delete(entry.id)
    patch(entry.id, change)
    settled({ ...entry, ...change }, failure)
  }

  // An entry marked uploading with no controller lost it when effects were cleaned up,
  // as React does when it hides a tree, so it starts again.
  useEffect(() => {
    for (const entry of entries) {
      if (running.current.size >= AT_ONCE) return
      const waiting = entry.status === 'queued' || entry.status === 'uploading'
      if (waiting && !running.current.has(entry.id)) void start(entry)
    }
  })

  useEffect(() => {
    const controllers = running.current
    return () => {
      for (const controller of controllers.values()) controller.abort()
      controllers.clear()
    }
  }, [])

  return {
    entries,
    add: (files: File[], replace: boolean) => {
      const added = files.map<UploadEntry>((file) => ({
        id: nextId.current++,
        file,
        status: 'queued',
      }))
      if (replace) for (const id of running.current.keys()) stop(id)
      setEntries((all) => (replace ? added : [...all, ...added]))
    },
    cancel: (id: number) => {
      stop(id)
      patch(id, { status: 'cancelled' })
    },
    retry: (id: number) => patch(id, { status: 'queued', progress: undefined }),
    remove: (id: number) => {
      stop(id)
      setEntries((all) => all.filter((entry) => entry.id !== id))
    },
  }
}
