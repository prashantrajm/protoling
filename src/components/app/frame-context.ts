import { createContext } from 'react'
import type { Device } from '@/lib/devices'

export interface FrameSettings {
  device: Device
  playing: boolean
  timeScale: number
  replayKey: number
}

export const FrameContext = createContext<FrameSettings | null>(null)
