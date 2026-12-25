/** What a quiet room is, and a voice close to the microphone, in decibels below the loudest. */
const QUIET = -56
const LOUD = -12

/** From a wave between -1 and 1 to a share of how loud it is for an ear. */
export function loudness(wave: Float32Array): number {
  let sum = 0
  for (const at of wave) sum += at * at
  const decibels = 10 * Math.log10(sum / Math.max(1, wave.length))
  return decibels > QUIET ? Math.min(1, (decibels - QUIET) / (LOUD - QUIET)) : 0
}

/**
 * Measures how loud a stream is. It keeps nothing, plays nothing, and leaves the stream open, which
 * is the page's to stop.
 */
export function listen(stream: MediaStream): { level: () => number; stop: () => void } | null {
  let context: AudioContext | undefined
  const stop = () => void context?.close().catch(() => {})
  try {
    context = new AudioContext()
    const meter = context.createAnalyser()
    meter.fftSize = 1024
    // Throws for a stream without sound.
    context.createMediaStreamSource(stream).connect(meter)
    const wave = new Float32Array(meter.fftSize)
    // A browser can begin it asleep. If it may not wake, the wire stays flat and all else works.
    context.resume().catch(() => {})
    return {
      level: () => {
        meter.getFloatTimeDomainData(wave)
        return loudness(wave)
      },
      stop,
    }
  } catch {
    stop()
    return null
  }
}
