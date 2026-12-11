import manifest from '../../public/city-compare/manifest.json'
import { summarizeFrames, type FrameSample } from './measurements'
import type { CityRenderer, Engine, Example, Frame } from './renderer'
import {
  direction,
  materialViews,
  route,
  sampleRoute,
  streetViews,
  type Pose,
} from './route'
import './style.css'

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
const reflection = element<HTMLInputElement>('#reflection')
const unbatched = element<HTMLInputElement>('#unbatched')
const delay = element<HTMLInputElement>('#delay')
const sceneButtons = document.querySelectorAll<HTMLButtonElement>('[data-example]')
const query = new URLSearchParams(location.search)
const scenes = {
  material: { description: '观察砖墙、混凝土、玻璃和金属店招。', views: materialViews },
  model: { description: '沿两段街道检查立面接缝、门洞、台阶和路缘。', views: streetViews },
  tour: { description: '从城区鸟瞰进入街面，跨过边界、转身并返场。', views: [...route.slice(0, 1), ...streetViews] },
}

interface Playback {
  startedAt: number
  previous?: number
  samples: FrameSample[][]
  peakBytes?: number
  content: Set<string>
  transitions: { ms: number; segment: number; visible: string[] }[]
}

let engine: Engine = query.get('engine') === 'three' ? 'three' : 'cesium'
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
let lastTick = 0
let lastStatus = ''
const keys = new Set<string>()
const currentView = 'current'

function show(message: string) {
  if (message === lastStatus) return
  status.value = message
  lastStatus = message
}

function setManual(active: boolean) {
  manualMode = active
  keys.clear()
  manual.setAttribute('aria-pressed', String(active))
  manual.textContent = active ? '退出自由漫游' : '自由漫游'
  viewport.dataset.manual = String(active)
  element('#manual-help').hidden = !active
  if (active) viewport.focus()
}

function resetPlayback() {
  playback = undefined
  play.textContent = '回放路线'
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
  for (const section of ['material', 'model', 'tour']) {
    element(`#${section}-controls`).hidden = example !== section
  }
  for (const button of sceneButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.example === example))
  }
  view.replaceChildren(...scenes[example].views.map((item, index) =>
    new Option(item.label, String(index))))
  view.value = '0'
  pose = scenes[example].views[0]
}

function collect(run?: Playback) {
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
    reflection: example === 'material' && engine === 'three' && reflection.checked,
    userAgent: navigator.userAgent,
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
      name: route[index + 1].label,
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

function move(elapsed: number) {
  const advance = Number(keys.has('arrowup')) - Number(keys.has('arrowdown'))
  const strafe = Number(keys.has('arrowright')) - Number(keys.has('arrowleft'))
  const lift = Number(keys.has('pageup')) - Number(keys.has('pagedown'))
  const turn = Number(keys.has('l')) - Number(keys.has('j'))
  const tilt = Number(keys.has('i')) - Number(keys.has('k'))
  if (!advance && !strafe && !lift && !turn && !tilt) return
  const [east, north] = direction({ ...pose, pitch: 0 })
  const [x, y, z] = pose.position
  const time = Math.min(0.05, elapsed / 1000)
  const distance = time * (keys.has('shift') ? 20 : 4)
  pose = {
    position: [
      Math.min(110, Math.max(-110, x + (east * advance + north * strafe) * distance)),
      Math.min(110, Math.max(-120, y + (north * advance - east * strafe) * distance)),
      Math.min(100, Math.max(1.7, z + lift * distance)),
    ],
    heading: pose.heading + turn * time * 80,
    pitch: Math.min(85, Math.max(-85, pose.pitch + tilt * time * 80)),
  }
}

function observeFrame(now: number, segment: number) {
  if (!renderer) return
  frame = renderer.draw(pose)
  const visible = frame.content.length > 0
  const names = frame.content.join(',')
  if (viewport.dataset.content !== names) viewport.dataset.content = names
  if (visible && firstVisibleAt === undefined) {
    firstVisibleAt = performance.now()
    capture.disabled = false
    exportButton.disabled = false
    play.disabled = false
    manual.disabled = false
  }
  const detailVisible = frame.content.some(name =>
    /^(west|east|corner)/.test(name))
  if (inspectionAt !== undefined && firstDetailVisibleMs === undefined && detailVisible) {
    firstDetailVisibleMs = Math.round(performance.now() - inspectionAt)
  }
  if (playback) {
    if (playback.previous !== undefined) {
      playback.samples[segment].push({ interval: now - playback.previous, visible, calls: frame.drawCalls })
    }
    playback.previous = now
    if (frame.memory) playback.peakBytes = Math.max(playback.peakBytes ?? 0, frame.memory.bytes)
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
    routeFrame = sampleRoute(route, (now - playback.startedAt) / 1000)
    pose = routeFrame.pose
  } else if (manualMode) {
    move(now - lastTick)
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
  const caption = playback && routeFrame ? route[routeFrame.segment + 1].label
    : evidence ? '路线回放完成'
      : manualMode ? '自由漫游'
        : view.selectedOptions[0]?.text ?? '当前机位'
  if (failed) show(`${caption} · ${failed} 个资源加载失败`)
  else if (firstVisibleAt !== undefined) show(caption)
  animation = requestAnimationFrame(tick)
}

function release() {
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
  capture.disabled = true
  exportButton.disabled = true
  play.disabled = true
  manual.disabled = true
  retry.hidden = false
  show('场景加载失败，请重试。')
}

async function load() {
  release()
  resetPlayback()
  setManual(false)
  const request = new AbortController()
  controller = request
  retry.hidden = true
  capture.disabled = true
  exportButton.disabled = true
  play.disabled = true
  manual.disabled = true
  reflection.disabled = engine === 'cesium'
  if (reflection.disabled) reflection.checked = false
  element('#reflection-note').hidden = engine === 'three'
  viewport.dataset.content = ''
  evidence = undefined
  showSummary()
  frame = undefined
  loadingAt = performance.now()
  firstVisibleAt = undefined
  inspectionAt = loadingAt
  firstDetailVisibleMs = undefined
  resetFixedSamples()
  performance.setResourceTimingBufferSize(2000)
  show('正在加载场景…')
  try {
    const adapter = engine === 'cesium' ? await import('./cesiumRenderer') : await import('./threeRenderer')
    request.signal.throwIfAborted()
    const created = await adapter.createRenderer(viewport, {
      example,
      unbatched: unbatched.checked,
      delay: example === 'tour' && delay.checked,
    }, request.signal)
    if (request.signal.aborted) {
      created.dispose()
      return
    }
    renderer = created
    renderer.reflection(example === 'material' && engine === 'three' && reflection.checked)
    animation = requestAnimationFrame(tick)
  } catch (error) {
    if (!request.signal.aborted) fail(error)
  }
}

for (const button of sceneButtons) {
  button.addEventListener('click', () => {
    const selected = button.dataset.example as Example
    if (example === selected) return
    example = selected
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
  evidence = undefined
  showSummary()
  pose = selected
  inspectionAt = performance.now()
  firstDetailVisibleMs = undefined
  resetFixedSamples()
})

reflection.addEventListener('change', () => {
  renderer?.reflection(reflection.checked)
  resetFixedSamples()
})
unbatched.addEventListener('change', () => void load())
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
  evidence = undefined
  showSummary()
  view.value = '0'
  pose = route[0]
  resetFixedSamples()
  playback = {
    startedAt: performance.now(),
    samples: route.slice(1).map(() => []),
    content: new Set(),
    transitions: [],
  }
  play.textContent = '停止回放'
})
manual.addEventListener('click', () => {
  useCurrentView()
  resetPlayback()
  evidence = undefined
  showSummary()
  resetFixedSamples()
  setManual(!manualMode)
})

const movementKeys = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown',
  'shift', 'i', 'j', 'k', 'l'])
viewport.addEventListener('keydown', event => {
  const key = event.key.toLowerCase()
  if (!manualMode || !movementKeys.has(key)) return
  event.preventDefault()
  keys.add(key)
})
viewport.addEventListener('keyup', event => {
  keys.delete(event.key.toLowerCase())
})
viewport.addEventListener('blur', () => {
  keys.clear()
})
viewport.addEventListener('pointerdown', event => {
  if (!manualMode || event.button !== 0) return
  viewport.focus()
  viewport.setPointerCapture(event.pointerId)
})
viewport.addEventListener('pointermove', event => {
  if (!manualMode || !viewport.hasPointerCapture(event.pointerId)) return
  pose = {
    ...pose,
    heading: pose.heading + event.movementX * 0.22,
    pitch: Math.min(85, Math.max(-85, pose.pitch - event.movementY * 0.22)),
  }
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
addEventListener('pagehide', event => {
  if (!event.persisted) release()
})

configureScene()
void load()
