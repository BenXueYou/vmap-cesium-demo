import manifest from '../../public/city-compare/manifest.json'
import { bindManualNavigation } from './manualNavigation'
import { summarizeFrames, type FrameSample } from './measurements'
import type { CityRenderer, Engine, Example, Frame } from './renderer'
import {
  materialViews,
  pressureRoute,
  puddleView,
  route,
  sampleRoute,
  signReflectionView,
  streetViews,
  type Pose,
} from './route'
import './style.css'
import { enterWalk } from './walking'
import { hasCityCoverage } from './tileNavigation'
import '../dock-materials/style.css'

function element<T extends HTMLElement>(selector: string): T {
  return document.querySelector<T>(selector)!
}

const viewport = element('#viewport')
const status = element<HTMLOutputElement>('#status')
const view = element<HTMLSelectElement>('#view')
const description = element('#description')
const capture = element<HTMLButtonElement>('#capture')
const exportButton = element<HTMLButtonElement>('#export')
const retry = element<HTMLButtonElement>('#retry')
const play = element<HTMLButtonElement>('#play')
const manual = element<HTMLButtonElement>('#manual')
const cameraControls = element<HTMLFieldSetElement>('#camera-controls')
const dusk = element<HTMLInputElement>('#dusk')
const reflection = element<HTMLInputElement>('#reflection')
const unbatched = element<HTMLInputElement>('#unbatched')
const delay = element<HTMLInputElement>('#delay')
const enhanced = element<HTMLInputElement>('#enhanced')
const pressure = element<HTMLInputElement>('#pressure')
const hd = element<HTMLInputElement>('#hd')
const adaptive = element<HTMLInputElement>('#adaptive')
const sceneButtons = document.querySelectorAll<HTMLButtonElement>('[data-example]')
const query = new URLSearchParams(location.search)
const cityStudy = element('.city-study')
const dockScene = element('#dock-scene')
const dockContent = element('#dock-content')
const dockInterface = element<HTMLTemplateElement>('#dock-interface')
const openDockButton = element<HTMLButtonElement>('#open-dock')
const closeDockButton = element<HTMLButtonElement>('#close-dock')
let dockController: AbortController | undefined
const scenes = {
  material: { description: '沿港湾咖啡店的门面观察橱窗、铺装和雨后积水。', views: materialViews },
  model: { description: '沿两段街道检查立面接缝、门洞、台阶和路缘。', views: streetViews },
  tour: { description: '从城区飞到雨后街角，或从水洼机位开始自由漫游。', views: [route[0], ...streetViews, puddleView, signReflectionView] },
}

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

const requestedEngine = query.get('engine')
let engine: Engine = requestedEngine === 'three' || requestedEngine === 'hybrid' ? requestedEngine : 'cesium'
const requestedExample = query.get('scene')
let example: Example = requestedExample === 'model' || requestedExample === 'tour' ? requestedExample : 'material'
let pose: Pose = scenes[example].views[0]
let renderer: CityRenderer | undefined
let controller: AbortController | undefined
let animation = 0
let playback: Playback | undefined
let frame: Frame | undefined
let firstVisibleAt: number | undefined
let inspectionAt: number | undefined
let firstDetailVisibleMs: number | undefined
let fixedSamples: FrameSample[] = []
let previousFixedTick: number | undefined
let loadingAt = 0
let evidence: ReturnType<typeof collect> | undefined
let manualMode = false
let walking = false
let pendingInteraction: number | undefined
let interactionSamples: number[] = []
let resolutionScale = 1
let scaleCheckAt = 0
let scaleIntervals: number[] = []
let scaleChanges: { ms: number; scale: number; fps: number }[] = []
let lastTick = 0
let lastStatus = ''
const currentView = 'current'
const routeStops = () => pressure.checked ? pressureRoute : route
const supportsReflection = () => example === 'tour' || engine !== 'cesium'
const defaultEngine = () => engine === 'hybrid' ? example === 'tour' ? 'cesium' : 'three' : engine

function show(message: string) {
  if (message === lastStatus) return
  status.value = message
  lastStatus = message
}

function setManual(active: boolean) {
  manualMode = active
  navigation.reset()
  viewport.dataset.manual = String(active)
}

function setWalking(active: boolean) {
  walking = active
  manual.setAttribute('aria-pressed', String(active))
  manual.textContent = active ? '退出步行' : '步行'
}

function beginManual() {
  if (example !== 'tour' || !renderer) return false
  if (manualMode) return true
  useCurrentView()
  resetPlayback()
  evidence = undefined
  showSummary()
  resetFixedSamples()
  setManual(true)
  return true
}

function resetPlayback() {
  playback = undefined
  play.textContent = '回放路线'
  dusk.disabled = false
  reflection.disabled = !supportsReflection()
  enhanced.disabled = false
  pressure.disabled = false
  hd.disabled = false
}

function resetFixedSamples() {
  fixedSamples = []
  previousFixedTick = undefined
}

function useCurrentView() {
  if (!view.querySelector('option[value="current"]')) {
    view.add(new Option('当前机位', currentView, false, false))
    view.options[view.options.length - 1].disabled = true
  }
  view.value = currentView
}

function configureScene() {
  description.textContent = scenes[example].description
  element('#lighting-controls').hidden = example === 'model'
  for (const section of ['model', 'tour']) {
    element(`#${section}-controls`).hidden = example !== section
  }
  viewport.dataset.navigation = String(example === 'tour')
  if (example === 'tour') viewport.setAttribute('aria-describedby', 'manual-help')
  else viewport.removeAttribute('aria-describedby')
  for (const button of sceneButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.example === example))
  }
  view.replaceChildren(...scenes[example].views.map((item, index) =>
    new Option(item.label, String(index))))
  view.value = '0'
  pose = scenes[example].views[0]
}

function collect(run?: Playback) {
  const gl = renderer?.canvas.getContext('webgl2')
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
    assetVersion: manifest.version,
    engine,
    example,
    unbatched: example === 'model' && unbatched.checked,
    delay: example === 'tour' && delay.checked,
    lighting: example !== 'model' && dusk.checked ? 'dusk' : 'daylight',
    reflection: example !== 'model' && supportsReflection() && reflection.checked,
    enhanced: example === 'tour' && enhanced.checked,
    pressure: example === 'tour' && pressure.checked,
    groundMode: walking ? 'walk' : 'map',
    activeEngine: frame?.handoff?.engine ?? defaultEngine(),
    adaptiveResolution: example === 'tour' && adaptive.checked,
    scaleChanges,
    peakTileBytes: run?.peakTileBytes ?? null,
    handoffs: run?.handoffs ?? [],
    longFrames: run?.longFrames ?? [],
    interactionToDrawMs: interactionSamples,
    userAgent: navigator.userAgent,
    gpu: gl && gpuInfo ? String(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)) : null,
    viewport: [innerWidth, innerHeight],
    drawingBuffer: renderer ? [renderer.canvas.width, renderer.canvas.height] : null,
    firstVisibleMs: firstVisibleAt === undefined ? null : Math.round(firstVisibleAt - loadingAt),
    view: view.selectedOptions[0]?.text ?? null,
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

function showSummary() {
  const rows = evidence?.segments.map(segment => {
    const row = document.createElement('tr')
    for (const value of [segment.name, segment.p95Ms, segment.p99Ms, segment.over100Ms, segment.emptyFrames]) {
      row.insertCell().textContent = String(value ?? '—')
    }
    return row
  }) ?? []
  element('#segments').replaceChildren(...rows)
  element('#summary').hidden = !rows.length
}

function download(data: Blob, filename: string) {
  const url = URL.createObjectURL(data)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function observeFrame(now: number, segment: number) {
  if (!renderer) return
  frame = renderer.draw(pose)
  viewport.dataset.engine = frame.handoff?.engine ?? defaultEngine()
  const visible = frame.content.length > 0
  if (visible && pendingInteraction !== undefined) {
    interactionSamples.push(Math.round(performance.now() - pendingInteraction))
    if (interactionSamples.length > 240) interactionSamples.shift()
    pendingInteraction = undefined
  }
  const names = frame.content.join(',')
  if (viewport.dataset.content !== names) viewport.dataset.content = names
  if (visible && (example !== 'tour' || hasCityCoverage(frame.content)) && firstVisibleAt === undefined) {
    firstVisibleAt = performance.now()
    capture.disabled = false
    exportButton.disabled = false
    play.disabled = false
    manual.disabled = false
    cameraControls.disabled = false
  }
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
  retry.hidden = !frame.failures.length
}

function tick(now: number) {
  if (!renderer) return
  let routeFrame: ReturnType<typeof sampleRoute> | undefined
  if (playback) {
    routeFrame = sampleRoute(routeStops(), (now - playback.startedAt) / 1000)
    pose = routeFrame.pose
  } else if (manualMode) {
    navigation.tick(now - lastTick)
  }
  if (lastTick && example === 'tour' && adaptive.checked) {
    scaleIntervals.push(now - lastTick)
    if (now - scaleCheckAt >= 1250) {
      const fps = scaleIntervals.length * 1000 / scaleIntervals.reduce((sum, interval) => sum + interval, 0)
      const next = fps < 35 ? Math.max(0.6, resolutionScale - 0.1) : fps > 52 ? Math.min(1, resolutionScale + 0.1) : resolutionScale
      if (next !== resolutionScale) {
        resolutionScale = next
        renderer.scale(next)
        scaleChanges.push({ ms: Math.round(now - loadingAt), scale: next, fps: Math.round(fps) })
      }
      scaleIntervals = []
      scaleCheckAt = now
    }
  }
  lastTick = now
  try {
    observeFrame(now, routeFrame?.segment ?? 0)
  } catch (error) {
    fail(error)
    return
  }
  const failed = frame?.failures.length ?? 0
  if (routeFrame?.done) {
    evidence = collect(playback)
    resetPlayback()
    showSummary()
  }
  const caption = playback && routeFrame ? routeStops()[routeFrame.segment + 1].label
    : evidence ? '路线回放完成'
      : manualMode ? walking ? '步行' : '地图浏览'
        : view.selectedOptions[0]?.text ?? '当前机位'
  if (failed) show(`${caption} · ${failed} 个资源加载失败`)
  else if (firstVisibleAt !== undefined) show(caption)
  animation = requestAnimationFrame(tick)
}

function release() {
  navigation.reset()
  controller?.abort()
  renderer?.dispose()
  renderer = undefined
  cancelAnimationFrame(animation)
}

function fail(error: unknown) {
  console.error(error)
  release()
  resetPlayback()
  setManual(false)
  setWalking(false)
  capture.disabled = true
  exportButton.disabled = true
  play.disabled = true
  manual.disabled = true
  cameraControls.disabled = true
  retry.hidden = false
  show('场景加载失败，请重试。')
}

async function load() {
  release()
  resetPlayback()
  const request = new AbortController()
  controller = request
  retry.hidden = true
  capture.disabled = true
  exportButton.disabled = true
  play.disabled = true
  manual.disabled = true
  cameraControls.disabled = true
  reflection.disabled = !supportsReflection()
  element('#reflection-note').hidden = supportsReflection()
  viewport.dataset.hd = String(example === 'tour' && hd.checked)
  viewport.dataset.content = ''
  evidence = undefined
  showSummary()
  frame = undefined
  loadingAt = performance.now()
  firstVisibleAt = undefined
  inspectionAt = loadingAt
  firstDetailVisibleMs = undefined
  pendingInteraction = undefined
  interactionSamples = []
  resolutionScale = 1
  scaleCheckAt = loadingAt
  scaleIntervals = []
  scaleChanges = []
  lastTick = 0
  resetFixedSamples()
  performance.setResourceTimingBufferSize(2000)
  show('正在加载场景…')
  try {
    const adapter = engine === 'cesium' ? await import('./cesiumRenderer')
      : engine === 'three' ? await import('./threeRenderer') : await import('./hybridRenderer')
    request.signal.throwIfAborted()
    const created = await adapter.createRenderer(viewport, {
      example,
      unbatched: unbatched.checked,
      delay: example === 'tour' && delay.checked,
      pressure: example === 'tour' && pressure.checked,
      hd: example === 'tour' && hd.checked,
      recording: query.get('record') === '1',
    }, request.signal)
    if (request.signal.aborted) {
      created.dispose()
      return
    }
    renderer = created
    renderer.dusk(example !== 'model' && dusk.checked)
    renderer.reflection(example !== 'model' && supportsReflection() && reflection.checked)
    renderer.enhance?.(example === 'tour' && enhanced.checked)
    animation = requestAnimationFrame(tick)
  } catch (error) {
    if (!request.signal.aborted) fail(error)
  }
}

for (const button of sceneButtons) {
  button.addEventListener('click', () => {
    const selected = button.dataset.example as Example
    if (example === selected) return
    setManual(false)
    setWalking(false)
    example = selected
    if (example === 'tour') dusk.checked = true
    configureScene()
    void load()
  })
}

for (const input of document.querySelectorAll<HTMLInputElement>('input[name="engine"]')) {
  input.checked = input.value === engine
  input.addEventListener('change', () => {
    engine = input.value as Engine
    void load()
  })
}

view.addEventListener('change', () => {
  const selected = scenes[example].views[Number(view.value)]
  if (!selected) return
  resetPlayback()
  setManual(false)
  setWalking(false)
  evidence = undefined
  showSummary()
  pose = selected
  inspectionAt = performance.now()
  firstDetailVisibleMs = undefined
  resetFixedSamples()
})

dusk.addEventListener('change', () => {
  renderer?.dusk(dusk.checked)
  evidence = undefined
  showSummary()
  resetFixedSamples()
})
reflection.addEventListener('change', () => {
  renderer?.reflection(reflection.checked)
  evidence = undefined
  showSummary()
  resetFixedSamples()
})
unbatched.addEventListener('change', () => void load())
enhanced.checked = query.get('enhanced') === '1'
enhanced.addEventListener('change', () => {
  renderer?.enhance?.(enhanced.checked)
  evidence = undefined
  showSummary()
  resetFixedSamples()
})
pressure.checked = query.get('pressure') === '1'
pressure.addEventListener('change', () => {
  setWalking(false)
  configureScene()
  void load()
})
hd.checked = query.get('hd') === '1'
hd.addEventListener('change', () => void load())
adaptive.checked = query.get('adaptive') === '1'
adaptive.addEventListener('change', () => {
  resolutionScale = 1
  scaleCheckAt = performance.now()
  scaleIntervals = []
  scaleChanges = []
  renderer?.scale(1)
  evidence = undefined
  showSummary()
  resetFixedSamples()
})
dusk.checked = requestedExample === 'tour' && query.get('daylight') !== '1'
reflection.checked = query.get('reflection') === '1'
delay.checked = query.get('delay') === '1'
delay.addEventListener('change', () => void load())
retry.addEventListener('click', () => void load())
play.addEventListener('click', () => {
  if (playback) {
    resetPlayback()
    useCurrentView()
    return
  }
  if (!renderer) return
  setManual(false)
  setWalking(false)
  evidence = undefined
  showSummary()
  view.value = '0'
  pose = routeStops()[0]
  resetFixedSamples()
  playback = {
    startedAt: performance.now(),
    samples: routeStops().slice(1).map(() => []),
    content: new Set(),
    peakTileBytes: { cesium: 0, three: 0, overlap: 0 },
    transitions: [],
    handoffs: [],
    longFrames: [],
  }
  play.textContent = '停止回放'
  dusk.disabled = true
  reflection.disabled = true
  enhanced.disabled = true
  pressure.disabled = true
  hd.disabled = true
})
manual.addEventListener('click', () => {
  if (walking) {
    setWalking(false)
    navigation.reset()
    return
  }
  if (beginManual()) {
    pose = enterWalk(pose)
    setWalking(true)
    viewport.focus({ preventScroll: true })
  }
})

const navigation = bindManualNavigation(viewport, cameraControls, {
  start: beginManual,
  walking: () => walking,
  extent: () => pressure.checked ? 2470 : 490,
  getPose: () => pose,
  setPose(next) {
    if (next.position.some((value, index) => value !== pose.position[index]) || next.heading !== pose.heading || next.pitch !== pose.pitch) {
      pendingInteraction ??= performance.now()
    }
    pose = next
  },
})

capture.addEventListener('click', () => {
  if (!renderer) return
  try {
    renderer.draw(pose)
    renderer.canvas.toBlob(blob => {
      if (blob) download(blob, `harbor-${example}-${engine}-${view.value}.png`)
    })
  } catch (error) {
    fail(error)
  }
})
exportButton.addEventListener('click', () => {
  const data = JSON.stringify(evidence ?? collect(), null, 2)
  download(new Blob([data], { type: 'application/json' }), `harbor-${example}-${engine}.json`)
})

async function openDock() {
  release()
  resetPlayback()
  setManual(false)
  setWalking(false)
  cityStudy.hidden = true
  dockScene.hidden = false
  dockContent.replaceChildren(dockInterface.content.cloneNode(true))
  dockScene.focus({ preventScroll: true })
  const request = new AbortController()
  dockController = request
  try {
    const { mountDockMaterials } = await import('../dock-materials/main.js')
    request.signal.throwIfAborted()
    await mountDockMaterials(dockContent, request.signal)
  } catch (error) {
    if (request.signal.aborted) return
    console.error(error)
    element('#ltxt').textContent = '材质场景加载失败，请返回后重试。'
    request.abort()
  }
}

openDockButton.addEventListener('click', () => void openDock())
closeDockButton.addEventListener('click', () => {
  dockController?.abort()
  dockController = undefined
  dockContent.replaceChildren()
  dockScene.hidden = true
  cityStudy.hidden = false
  openDockButton.focus({ preventScroll: true })
  void load()
})

addEventListener('pagehide', event => {
  if (!event.persisted) {
    dockController?.abort()
    release()
  }
})

configureScene()
if (requestedExample === 'dock') void openDock()
else void load()
