import { useEffect, useRef } from 'react'
import { useAudioPlayer } from 'expo-audio'
import { buzz } from '@/lib/feel'
import { usePrefs } from '@/lib/prefs'

/** Rings and vibrates when something new is in the list. What is there when the screen opens is not new. */
export function useBell(ids: string[] | undefined) {
  const player = useAudioPlayer(require('../../assets/bell.wav'))
  const seen = useRef<Set<string> | null>(null)
  const sound = usePrefs((s) => s.sound)
  const all = ids?.join(',')
  useEffect(() => {
    if (all === undefined) return
    const now = all ? all.split(',') : []
    if (seen.current && now.some((id) => !seen.current!.has(id))) {
      buzz()
      if (sound) player.seekTo(0).then(() => player.play()).catch(() => {})
    }
    seen.current = new Set(now)
  }, [all, player, sound])
}
