import { useEffect, useState } from 'react'
import type { SpecMode } from '../types'

const key = 'siaab-spec-mode-v1'
export function useSpecMode() {
  const [mode, setMode] = useState<SpecMode>('simple')
  const [storageLoaded, setStorageLoaded] = useState(false)
  useEffect(() => {
    try { setMode(window.localStorage.getItem(key) === 'advanced' ? 'advanced' : 'simple') } catch { /* storage blocked */ }
    setStorageLoaded(true)
  }, [])
  useEffect(() => {
    if (!storageLoaded) return
    try { window.localStorage.setItem(key, mode) } catch { /* storage blocked: lasts until the page closes */ }
  }, [mode, storageLoaded])
  return [mode, setMode] as const
}
