import type { Pose } from './route'

function local(value: number) {
  return value - 1000 * Math.round(value / 1000)
}

function onWalkableSurface(east: number, north: number) {
  const x = local(east)
  const y = local(north)
  if (Math.abs(x) > 18.3 || y < -12) return y < -0.24
  if (y > 0.8) return false
  if (y <= -0.24) return true
  return x >= -11.21 && x <= -9.98
}

function groundHeight(east: number, north: number) {
  const x = local(east)
  const y = local(north)
  if (x > -11.25 && x < -9.95 && y > -1.13) return y > -0.63 ? 0.33 : 0.24
  return y >= -3.5 && Math.abs(x) <= 18.3 ? 0.15 : 0
}

function withEyeHeight(pose: Pose): Pose {
  const [east, north] = pose.position
  return { ...pose, position: [east, north, groundHeight(east, north) + 1.7] }
}

export function enterWalk(pose: Pose): Pose {
  const [east, north] = pose.position
  const x = Math.round(east / 1000) * 1000
  const y = Math.round(north / 1000) * 1000
  return withEyeHeight(onWalkableSurface(east, north) ? pose : {
    position: [x - 10, y - 4.2, 1.7], heading: 4, pitch: 0,
  })
}

export function walk(pose: Pose, next: Pose): Pose {
  const [east, north] = next.position
  const [previousEast, previousNorth] = pose.position
  if (onWalkableSurface(east, north)) return withEyeHeight(next)
  if (onWalkableSurface(east, previousNorth)) return withEyeHeight({ ...next, position: [east, previousNorth, 0] })
  if (onWalkableSurface(previousEast, north)) return withEyeHeight({ ...next, position: [previousEast, north, 0] })
  return { ...next, position: pose.position }
}
