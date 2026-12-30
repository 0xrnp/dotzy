export type CopyValue = string | (() => string | Promise<string>)

/**
 * Puts a text on the clipboard, and gives it back with why the browser refused, if it did. Rejects
 * only when the text itself cannot be made.
 */
export async function write(value: CopyValue): Promise<{ text: string; refused?: unknown }> {
  const made = typeof value === 'function' ? value() : value
  // Safari writes only inside the press, so it gets the promise before there is a text.
  const promised = typeof made === 'string' ? undefined : writeLater(made)
  // It fails with the text as well, and then the reason of the text is the one to tell.
  promised?.catch(() => {})
  const text = await made
  try {
    await (promised ?? navigator.clipboard.writeText(text))
    return { text }
  } catch (refused) {
    if (!promised) return { text, refused }
  }
  // A browser that cannot wait for a text may still take it now.
  try {
    await navigator.clipboard.writeText(text)
    return { text }
  } catch (refused) {
    return { text, refused }
  }
}

async function writeLater(text: Promise<string>): Promise<void> {
  const blob = text.then((words) => new Blob([words], { type: 'text/plain' }))
  // Without `ClipboardItem` nobody else waits for it.
  blob.catch(() => {})
  await navigator.clipboard.write([new ClipboardItem({ 'text/plain': blob })])
}
