import type { MotionValue } from 'motion/react'
import { createContext, useContext } from 'react'
import type { Device } from '@/lib/devices'

export type AppMode = 'device' | 'present' | 'iframe' | 'frame'

export interface MiniAppContextValue {
  project: string
  device: Device
  mode: AppMode
  /** 1 = real time, 4 = four times slower. */
  timeScale: number
  playing: boolean
  portalTarget: HTMLElement | null
  /** 0–1: how far a sheet covers the app. The app behind scales down with it. */
  sheetProgress: MotionValue<number>
  previousPathname: () => string | undefined
}

export const MiniAppContext = createContext<MiniAppContextValue | null>(null)

export function useMiniApp(hook = 'This hook'): MiniAppContextValue {
  const value = useContext(MiniAppContext)
  if (!value) throw new Error(`${hook} must be used inside a project's app/ routes`)
  return value
}

export function useDevice(): Device & { mode: AppMode } {
  const { device, mode } = useMiniApp('useDevice()')
  return { ...device, mode }
}

export function usePlayback(): { playing: boolean; timeScale: number } {
  const { playing, timeScale } = useMiniApp('usePlayback()')
  return { playing, timeScale }
}
