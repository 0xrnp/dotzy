import { useCallback, useEffect, useRef, useState } from 'react'

export interface SongFile {
  name: string
  player: HTMLAudioElement | null
  playing: boolean
  /** The browser cannot play it. */
  broken: boolean
}

const NONE: SongFile = { name: '', player: null, playing: false, broken: false }

/** Plays a file that the visitor chose. It stays on their computer. */
export function useSongFile() {
  const [song, setSong] = useState(NONE)
  const drop = useRef(() => {})
  const close = useCallback(() => {
    drop.current()
    drop.current = () => {}
    setSong(NONE)
  }, [])
  // The page can hide this and show it again, and then the player is gone.
  useEffect(() => close, [close])

  const play = useCallback((player: HTMLAudioElement) => {
    // Where the browser wants another press first, the button still says "Play".
    player.play().catch(() => {})
  }, [])

  const choose = useCallback(
    (file: File) => {
      drop.current()
      const address = URL.createObjectURL(file)
      const player = new Audio(address)
      const change = (part: Partial<SongFile>) =>
        setSong((old) => (old.player === player ? { ...old, ...part } : old))
      player.addEventListener('playing', () => change({ playing: true }))
      player.addEventListener('pause', () => change({ playing: false }))
      player.addEventListener('ended', () => change({ playing: false }))
      player.addEventListener('error', () => change({ playing: false, broken: true }))
      drop.current = () => {
        player.pause()
        player.removeAttribute('src')
        URL.revokeObjectURL(address)
      }
      setSong({ ...NONE, name: file.name, player })
      play(player)
    },
    [play],
  )

  return { song, choose, play, close }
}
