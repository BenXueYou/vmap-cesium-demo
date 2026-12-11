import type { Pose } from './route'

export type Example = 'material' | 'model' | 'tour'
export type Engine = 'cesium' | 'three'

export interface Settings {
  example: Example
  unbatched: boolean
  delay: boolean
}

export interface Frame {
  content: string[]
  failures: string[]
  drawCalls: number
  memory: { bytes: number; scope: string } | null
}

export interface CityRenderer {
  canvas: HTMLCanvasElement
  draw: (pose: Pose) => Frame
  reflection: (active: boolean) => void
  dispose: () => void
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
