import type { Motion } from '../engine/wire'
import { FireworksStage, type Script } from './stage'

/** Milliseconds that a picture stands for visitors who want no movement. */
const LOOK = 3000
/**
 * Milliseconds after which a show is over in any case. It takes 13 seconds at the most, but a tab
 * that nobody looks at gets no frames, and whoever waits for the promise must not wait for that.
 */
const LONGEST = 16_000
/** Longer than `--dz-move-burst`. */
const FADE = 700
/** What screen readers say has to come into an element that they know already. */
const SOON = 120

const shows = new WeakMap<Element, () => void>()

/**
 * Plays one show over the page and tells when it is over. It lies over everything and takes no
 * press and no focus, so whoever is busy goes on.
 */
export function playOver(
  home: Element,
  script: Script,
  motion: Motion,
  revision: string,
): Promise<void> {
  // One at a time. A second one would only be noise.
  shows.get(home)?.()
  return new Promise((resolve) => {
    const box = document.createElement('div')
    box.className = 'dz-dot-fireworks-over'
    if (script.words) box.dataset.words = ''
    const said = document.createElement('span')
    said.className = 'dz-hidden'
    said.setAttribute('role', 'status')
    const canvas = document.createElement('canvas')
    canvas.setAttribute('aria-hidden', 'true')
    box.append(said, canvas)
    home.append(box)

    let isOver = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const endIn = (time: number) => {
      clearTimeout(timer)
      timer = setTimeout(end, time)
    }
    const speak = setTimeout(() => {
      said.textContent = script.words
    }, SOON)
    const end = () => {
      if (isOver) return
      isOver = true
      clearTimeout(timer)
      clearTimeout(speak)
      shows.delete(home)
      stage.destroy()
      box.dataset.ending = ''
      // Not by the end of the transition, which never comes in a hidden tab.
      if (motion === 'lively') setTimeout(() => box.remove(), FADE)
      else box.remove()
      resolve()
    }
    const stage = new FireworksStage(box, canvas, {
      motion,
      follows: false,
      onPlay: () => endIn(LONGEST),
      onWritten: (written) => {
        said.className = written ? 'dz-hidden' : 'dz-dot-fireworks-words'
      },
      onEnd: () => {
        if (motion === 'lively') end()
      },
    })
    shows.set(home, end)
    stage.refresh(revision)
    stage.play(script)
    endIn(motion === 'lively' && stage.draws ? LONGEST : LOOK)
  })
}
