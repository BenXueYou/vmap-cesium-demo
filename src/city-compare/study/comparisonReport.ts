import { qingdao } from '../geoScene'
import type { Engine, Frame } from '../rendering/renderer'
import type { Pose, Stop } from '../route'
import { hasCityCoverage } from '../tileNavigation'
import { summarizeFrames, type FrameSample } from './measurements'

interface Playback {
  startedAt: number
  previous?: number
  samples: FrameSample[][]
  peakBytes?: number
  peakTileBytes: { cesium: number; three: number; overlap: number }
  content: Set<string>
  transitions: { ms: number; segment: number; visible: string[] }[]
  handoffs: { ms: number; segment: number; handoff: NonNullable<Frame['handoff']> }[]
  longFrames: { ms: number; segment: number; interval: number }[]
}

interface ReportContext {
  canvas: HTMLCanvasElement | undefined
  geographic: boolean
  routeName: string
  engine: Engine
  delay: boolean
  lighting: string
  nightLights: boolean
  reflection: boolean
  enhanced: boolean
  pressure: boolean
  walking: boolean
  adaptive: boolean
  scaleChanges: { ms: number; scale: number; fps: number }[]
  view: string | null
  pose: Pose
  frame: Frame | undefined
  routeStops: () => readonly Stop[]
}

export function startPlayback(stops: readonly Stop[]): Playback {
  return {
    startedAt: performance.now(),
    samples: stops.slice(1).map(() => []),
    content: new Set(),
    peakTileBytes: { cesium: 0, three: 0, overlap: 0 },
    transitions: [],
    handoffs: [],
    longFrames: [],
  }
}

export function createComparisonReport() {
  let loadingAt = 0
  let firstVisibleAt: number | undefined
  let inspectionAt: number | undefined
  let firstDetailVisibleMs: number | undefined
  let pendingInteraction: number | undefined
  let interactionSamples: number[] = []
  let fixedSamples: FrameSample[] = []
  let previousFixedTick: number | undefined

  function resetFixedSamples() {
    fixedSamples = []
    previousFixedTick = undefined
  }

  function observeFrame(frame: Frame, now: number, segment: number, engine: Engine, manualMode: boolean, playback?: Playback) {
    const visible = frame.content.length > 0 || Boolean(frame.globeVisible)
    if (visible && pendingInteraction !== undefined) {
      interactionSamples.push(Math.round(performance.now() - pendingInteraction))
      if (interactionSamples.length > 240) interactionSamples.shift()
      pendingInteraction = undefined
    }
    // 漫游需要地球或城区覆盖才计为可操作首帧。
    const firstUsableFrame = visible && Boolean(frame.globeVisible || hasCityCoverage(frame.content)) && firstVisibleAt === undefined
    if (firstUsableFrame) firstVisibleAt = performance.now()
    const detailVisible = frame.content.some(name =>
      /^(west|east|corner)/.test(name))
    if (inspectionAt !== undefined && firstDetailVisibleMs === undefined && detailVisible) {
      firstDetailVisibleMs = Math.round(performance.now() - inspectionAt)
    }
    if (playback) {
      if (playback.previous !== undefined) {
        const interval = now - playback.previous
        playback.samples[segment].push({ interval, visible, calls: frame.drawCalls })
        if (interval > 100) playback.longFrames.push({ ms: Math.round(now - playback.startedAt), segment, interval })
      }
      playback.previous = now
      if (frame.memory) playback.peakBytes = Math.max(playback.peakBytes ?? 0, frame.memory.bytes)
      const handoff = frame.handoff
      const peaks = playback.peakTileBytes
      peaks.cesium = Math.max(peaks.cesium, handoff?.cesiumBytes ?? (engine === 'cesium' ? frame.memory?.bytes ?? 0 : 0))
      peaks.three = Math.max(peaks.three, handoff?.threeBytes ?? (engine === 'three' ? frame.memory?.bytes ?? 0 : 0))
      if (handoff?.overlapping) peaks.overlap = Math.max(peaks.overlap, (handoff.cesiumBytes ?? 0) + (handoff.threeBytes ?? 0))
      const lastHandoff = playback.handoffs.at(-1)?.handoff
      if (handoff && (!lastHandoff || handoff.transitions !== lastHandoff.transitions || handoff.overlapping !== lastHandoff.overlapping)) {
        playback.handoffs.push({ ms: Math.round(now - playback.startedAt), segment, handoff })
      }
      const content = playback.content
      frame.content.forEach(name =>
        content.add(name))
      const layers = [...new Set(frame.content)].sort()
      const previous = playback.transitions.at(-1)
      if (!previous || previous.visible.join() !== layers.join() || previous.segment !== segment) {
        playback.transitions.push({ ms: Math.round(now - playback.startedAt), segment, visible: layers })
      }
    } else if (!manualMode && visible) {
      if (previousFixedTick !== undefined) {
        fixedSamples.push({ interval: now - previousFixedTick, visible, calls: frame.drawCalls })
        if (fixedSamples.length > 180) fixedSamples.shift()
      }
      previousFixedTick = now
    }
    return firstUsableFrame
  }

  function snapshot(context: ReportContext, run?: Playback) {
    const { canvas, geographic, routeName, engine, delay, lighting, nightLights, reflection,
      enhanced, pressure, walking, adaptive, scaleChanges, view, pose, frame, routeStops } = context
    const gl = canvas?.getContext('webgl2')
    const gpuInfo = gl?.getExtension('WEBGL_debug_renderer_info')
    const resources = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter(entry =>
        entry.name.includes('/city-compare/') && entry.startTime >= loadingAt)
      .map(entry => ({
        url: entry.name,
        ms: Math.round(entry.duration),
        transferBytes: entry.transferSize,
        decodedBytes: entry.decodedBodySize,
        duringRoute: run ? entry.startTime >= run.startedAt : null,
      }))
    return {
      assetVersion: 'harbor-city-4',
      geographicScene: geographic ? { city: 'qingdao', origin: qingdao } : null,
      tourRoute: routeName,
      engine,
      example: 'tour',
      delay,
      lighting,
      nightLights,
      reflection,
      enhanced,
      pressure,
      groundMode: walking ? 'walk' : 'map',
      activeEngine: frame?.handoff?.engine ?? (engine === 'hybrid' ? 'cesium' : engine),
      adaptiveResolution: adaptive,
      scaleChanges,
      peakTileBytes: run?.peakTileBytes ?? null,
      handoffs: run?.handoffs ?? [],
      longFrames: run?.longFrames ?? [],
      interactionToDrawMs: interactionSamples,
      userAgent: navigator.userAgent,
      gpu: gl && gpuInfo ? String(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)) : null,
      viewport: [innerWidth, innerHeight],
      drawingBuffer: canvas ? [canvas.width, canvas.height] : null,
      firstVisibleMs: firstVisibleAt === undefined ? null : Math.round(firstVisibleAt - loadingAt),
      view,
      pose,
      firstDetailVisibleMs: firstDetailVisibleMs ?? null,
      fixedViewFrames: summarizeFrames(fixedSamples),
      visibleContent: run ? [...run.content] : frame?.content,
      transitions: run?.transitions ?? [],
      drawCalls: frame?.drawCalls ?? null,
      memory: frame?.memory ? { ...frame.memory, routePeakBytes: run?.peakBytes ?? null } : null,
      failures: frame?.failures ?? [],
      resources,
      transferBytes: resources.reduce((total, request) =>
        total + request.transferBytes, 0),
      segments: run?.samples.map((samples, index) => ({
        name: routeStops()[index + 1].label,
        ...summarizeFrames(samples),
      })) ?? [],
    }
  }

  return {
    get ready() { return firstVisibleAt !== undefined },
    reset(loadedAt: number) {
      loadingAt = loadedAt
      firstVisibleAt = undefined
      inspectionAt = loadedAt
      firstDetailVisibleMs = undefined
      pendingInteraction = undefined
      interactionSamples = []
      resetFixedSamples()
    },
    inspect() {
      inspectionAt = performance.now()
      firstDetailVisibleMs = undefined
      resetFixedSamples()
    },
    recordInteraction() { pendingInteraction ??= performance.now() },
    resetFixedSamples,
    observeFrame,
    snapshot,
  }
}
