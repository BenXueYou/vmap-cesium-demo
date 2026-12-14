export type Position = [east: number, north: number, up: number]

export interface Pose {
  position: Position
  heading: number
  pitch: number
}

export interface Stop extends Pose {
  label: string
  seconds: number
}

function stop(label: string, seconds: number, position: Position, heading: number, pitch: number): Stop {
  return {
    label,
    seconds,
    position,
    heading,
    pitch,
  }
}

export const puddleView = stop('水洼', 0, [-10, -6.7, 1.7], 10, -13)
export const signReflectionView = stop('水洼倒影', 0, [-9.9, -4.55, 1.7], 4, -32)

export const materialViews = [
  stop('正视', 0, [-9, -11, 3.8], 0, -1),
  stop('斜视', 0, [-18, -10, 3.2], 43, -4),
  stop('贴近', 0, [-10, -1.9, 1.7], 12, 5),
  puddleView,
  signReflectionView,
  stop('门口正视', 0, [-10.12, -4.20, 1.7], 4, 0),
  stop('贴墙斜视', 0, [-7.25, -1.85, 1.85], -24, 1),
  stop('沿路缘回望', 0, [-7.95, -4.85, 1.7], -49, -26),
]

export const streetViews = [
  stop('共同边界', 0, [0, -9, 3], 0, 5),
  stop('门洞侧壁', 0, [-10, -2.7, 1.7], 15, 2),
  stop('店招', 0, [-9, -4.3, 1.7], 0, 19),
  stop('路缘', 0, [-6, -4.5, 1.7], 54, -25),
  stop('两段街道', 0, [0, -30, 24], 0, -35),
]

export const route = [
  stop('城区鸟瞰', 0, [-90, -315, 210], 15, -31),
  { ...puddleView, label: '下探至雨后街角', seconds: 4 },
  stop('沿街跨界', 8, [10, -4, 1.7], 20, 3),
  stop('掉头 180°', 12, [10, -4, 1.7], 200, 3),
  stop('拉远至鸟瞰', 16, [-90, -315, 210], 375, -31),
  { ...puddleView, label: '返回雨后街角', seconds: 21, heading: puddleView.heading + 360 },
  stop('回到鸟瞰', 25, [-90, -315, 210], 375, -31),
]

export const pressureRoute = [
  ...route.slice(0, 5),
  stop('东段上空', 22, [976, -110, 85], 372, -36),
  stop('东段近景', 26, [990, -7, 2], 370, -13),
  stop('东北段上空', 33, [976, 890, 85], 372, -36),
  stop('东北段近景', 37, [990, 993, 2], 370, -13),
  stop('北段上空', 44, [-24, 890, 85], 372, -36),
  stop('北段近景', 48, [-10, 993, 2], 370, -13),
  stop('北段拉远', 51, [-24, 890, 110], 372, -32),
  stop('东北段返场上空', 55, [976, 890, 110], 372, -32),
  stop('东北段返场', 58, [990, 993, 2], 370, -13),
  stop('东北段拉远', 61, [976, 890, 110], 372, -32),
  stop('东段返场上空', 67, [976, -110, 110], 372, -32),
  stop('东段返场', 70, [990, -7, 2], 370, -13),
  stop('东段拉远', 73, [976, -110, 110], 372, -32),
  stop('港湾咖啡上空', 80, [-24, -110, 110], 372, -32),
  { ...puddleView, label: '回到港湾咖啡', seconds: 85, heading: 370 },
]

export function sampleRoute(stops: readonly Stop[], seconds: number) {
  const nextIndex = stops.findIndex((item, index) =>
    index > 0 && item.seconds > seconds)
  if (nextIndex === -1) return { pose: stops[stops.length - 1], segment: stops.length - 2, done: true }
  const from = stops[nextIndex - 1]
  const to = stops[nextIndex]
  const progress = Math.max(0, (seconds - from.seconds) / (to.seconds - from.seconds))
  const interpolate = (start: number, end: number) => start + (end - start) * progress
  const pose: Pose = {
    position: [
      interpolate(from.position[0], to.position[0]),
      interpolate(from.position[1], to.position[1]),
      interpolate(from.position[2], to.position[2]),
    ],
    heading: interpolate(from.heading, to.heading),
    pitch: interpolate(from.pitch, to.pitch),
  }
  return { pose, segment: nextIndex - 1, done: false }
}

export const verticalFov = 48
export const near = 0.08
export const far = 6500
export const origin: Position = [0, 0, 0]

export function direction(pose: Pose): Position {
  const heading = pose.heading * Math.PI / 180
  const pitch = pose.pitch * Math.PI / 180
  return [Math.sin(heading) * Math.cos(pitch), Math.cos(heading) * Math.cos(pitch), Math.sin(pitch)]
}
