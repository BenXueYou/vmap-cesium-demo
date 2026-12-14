import type { Pose } from './route'

export type Example = 'material' | 'model' | 'tour'
export type Engine = 'cesium' | 'three' | 'hybrid'

export const streetLighting = {
  daylight: { background: '#b0c4c8', sun: '#ffffff', intensity: 2 },
  dusk: { background: '#5b7088', sun: '#b8c9ff', intensity: 0.55 },
}

export interface Settings {
  example: Example
  unbatched: boolean
  delay: boolean
  pressure?: boolean
  hd?: boolean
  recording?: boolean
}

export interface Frame {
  content: string[]
  failures: string[]
  drawCalls: number
  memory: { bytes: number; scope: string } | null
  handoff?: {
    engine: Exclude<Engine, 'hybrid'>
    transitions: number
    ms: number | null
    preloadingMs: number | null
    overlapping: boolean
    cesiumBytes: number | null
    threeBytes: number | null
  }
}

export interface CityRenderer {
  canvas: HTMLCanvasElement
  draw: (pose: Pose) => Frame
  dusk: (active: boolean) => void
  reflection: (active: boolean) => void
  enhance?: (active: boolean) => void
  scale: (value: number) => void
  dispose: () => void
}

export function tourTiles(settings: Settings) {
  return asset(`${settings.pressure ? 'pressure' : 'city'}${settings.delay ? '-delayed' : ''}.json`)
}

export function asset(filename: string, delayed = false): string {
  const url = new URL(`${import.meta.env.BASE_URL}city-compare/${filename}`, location.href)
  if (delayed) url.searchParams.set('detailDelay', '3000')
  return url.href
}

export function measureDrawCalls(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2')
  if (!gl) return () => 0
  const methods = ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const
  let count = 0
  for (const method of methods) {
    const draw = gl[method].bind(gl) as (...parameters: number[]) => void
    gl[method] = (...parameters: number[]) => {
      count++
      draw(...parameters)
    }
  }
  return () => {
    const calls = count
    count = 0
    return calls
  }
}
