import type { Pose } from './route'

export function hybridTarget(pose: Pose, active: 'cesium' | 'three', pressure = false) {
  const [east, north, up] = pose.position
  const local = (value: number) => pressure ? value - 1000 * Math.round(value / 1000) : value
  const distance = Math.hypot(Math.max(0, Math.abs(local(east)) - 18), Math.max(0, Math.abs(local(north)) - 12))
  const preload = distance <= 60 && up <= 72
  const near = active === 'three' ? distance <= 17 && up <= 20 : distance <= 7 && up <= 9
  return { preload, engine: near ? 'three' as const : 'cesium' as const }
}

export function hasCityCoverage(content: readonly string[]) {
  return content.some(name => /^(city-|district|pressure-)/.test(name))
}

export function hasStreetDetail(content: readonly string[]) {
  return content.includes('west.glb') || content.includes('east.glb')
}
