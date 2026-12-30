/** Every browser can read at this rate, and an hour of sound takes a fifth of the memory. */
const RATE = 8000

/**
 * How loud a sound is from its start to its end, as numbers from 0 to 1, for `peaks` of an
 * `AudioPlayer`. The loudest place is 1. It reads and unpacks the whole file, and an hour of sound
 * takes hundreds of megabytes for a moment. So do it once, where the sound is added, and keep the
 * numbers beside it. It runs only in a browser, and fails for a file that the browser cannot play.
 */
export async function peaksOf(file: Blob | ArrayBuffer, count = 240): Promise<number[]> {
  // Unpacking empties what it is given, and an `ArrayBuffer` belongs to the page.
  const bytes = file instanceof ArrayBuffer ? file.slice(0) : await file.arrayBuffer()
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(bytes)
  const peaks = Array.from({ length: Math.max(1, Math.floor(count) || 1) }, () => 0)
  for (let channel = 0; channel < sound.numberOfChannels; channel++) {
    const samples = sound.getChannelData(channel)
    for (let i = 0; i < samples.length; i++) {
      const at = Math.floor((i / samples.length) * peaks.length)
      const loud = Math.abs(samples[i] ?? 0)
      if (loud > (peaks[at] ?? 0)) peaks[at] = loud
    }
  }
  const loudest = peaks.reduce((a, b) => Math.max(a, b), 0)
  // Two digits are more than the dots can show, and short to store.
  return peaks.map((peak) => (loudest > 0 ? Math.round((peak / loudest) * 100) / 100 : 0))
}

/** As many numbers as there are columns. Of several in one column the loudest counts. */
export function resample(peaks: readonly number[], columns: number): number[] {
  return Array.from({ length: columns }, (_, column) => {
    const from = Math.floor((column * peaks.length) / columns)
    const to = Math.max(from + 1, Math.floor(((column + 1) * peaks.length) / columns))
    let loudest = 0
    for (let i = from; i < to; i++) {
      const peak = peaks[i] ?? 0
      if (peak > loudest) loudest = peak
    }
    return Math.min(1, loudest)
  })
}
