import { bindDockScene } from './study/dockScene'
import { selectInitialView, selectRoute, tourViews } from './study/sceneSelection'
import { bindManualNavigation } from './study/manualNavigation'
import { createComparisonReport, startPlayback } from './study/comparisonReport'
import type { CityRenderer, Engine, Frame } from './rendering/renderer'
import {
  cityRoute,
  cityViews,
  sampleRoute,
  type Pose,
} from './route'
import './style.css'
import { enterWalk } from './study/walking'
import {
  inCity,
  worldExtent,
} from './geoScene'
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
const delay = element<HTMLInputElement>('#delay')
const enhanced = element<HTMLInputElement>('#enhanced')
const pressure = element<HTMLInputElement>('#pressure')
const panorama = element<HTMLInputElement>('#panorama')
const hd = element<HTMLInputElement>('#hd')
const adaptive = element<HTMLInputElement>('#adaptive')
const query = new URLSearchParams(location.search)
const nightLights = element<HTMLInputElement>('#night-lights')
nightLights.checked = query.get('nightLights') !== '0'
const clock = element<HTMLFieldSetElement>('#sky-clock')
const skyTime = element<HTMLInputElement>('#sky-time')
const readout = element<HTMLOutputElement>('#sky-readout')
const presets = Array.from(clock.querySelectorAll<HTMLButtonElement>('button[data-minute]'))
const requestedTime = query.get('time')
skyTime.value = requestedTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(requestedTime)
  ? String(Number(requestedTime.slice(0, 2)) * 60 + Number(requestedTime.slice(3)))
  : query.get('daylight') === '1' ? '765' : '1060'
const world = element<HTMLInputElement>('#world')
world.checked = query.get('world') === '1'
const geographic = () => example === 'tour' && world.checked && !pressure.checked
const requestedEngine = query.get('engine')
let engine: Engine = requestedEngine === 'three' || requestedEngine === 'hybrid' ? requestedEngine : 'cesium'
const requestedExample = query.get('scene')
const example = 'tour'
let views = tourViews(false, engine)
let pose: Pose = views[0]
let renderer: CityRenderer | undefined
let controller: AbortController | undefined
let animation = 0
const report = createComparisonReport()
let playback: ReturnType<typeof startPlayback> | undefined
let frame: Frame | undefined
let loadingAt = 0
let evidence: ReturnType<typeof collect> | undefined
let manualMode = false
let walking = false
let resolutionScale = 1
let scaleCheckAt = 0
let scaleIntervals: number[] = []
let scaleChanges: { ms: number; scale: number; fps: number }[] = []
let lastTick = 0
let lastStatus = ''
const currentView = 'current'
// 按当前漫游选项选择路线，播放、分段统计和导出共用这套关键帧。
function routeStops() {
  return selectRoute(pressure.checked, panorama.checked)
}
const supportsReflection = () => true
const defaultEngine = () => engine === 'hybrid' ? 'cesium' : engine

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

/**
 * 开始手动模式的函数
 * 用于切换到手动操作模式，根据当前状态决定是否允许切换
 * @returns {boolean} 返回布尔值表示是否成功切换到手动模式
 */
function beginManual() {
  // 如果当前不是'tour'模式或者渲染器不存在，则不允许切换到手动模式
  if (example !== 'tour' || !renderer) return false
  // 如果已经是手动模式，则直接返回true
  if (manualMode) return true

  // 切换到手动模式的相关操作
  useCurrentView()      // 使用当前视图
  resetPlayback()       // 重置播放状态
  evidence = undefined  // 清除证据
  showSummary()         // 显示摘要
  report.resetFixedSamples()   // 重置固定样本
  setManual(true)       // 设置为手动模式
  return true           // 返回表示成功切换到手动模式
}

/**
 * 重置播放状态和相关控件功能的函数
 * 当需要重新开始或重置播放时调用此函数
 */
function resetPlayback() {
  playback = undefined // 将播放状态设置为未定义，表示当前没有正在进行的播放
  play.textContent = '回放路线' // 更新播放按钮的文本为"回放路线"
  dusk.disabled = false // 启用黄昏模式选项
  clock.disabled = false // 启用时钟显示选项
  reflection.disabled = !supportsReflection() // 根据设备是否支持反射效果来启用/禁用反射选项
  enhanced.disabled = false // 启用增强效果选项
  pressure.disabled = false // 启用压力显示选项
  panorama.disabled = pressure.checked // 如果压力显示已选中，则禁用全景图选项
  hd.disabled = false // 启用高清显示选项
}

function useCurrentView() {
  if (!view.querySelector('option[value="current"]')) {
    view.add(new Option('当前机位', currentView, false, false))
    view.options[view.options.length - 1].disabled = true
  }
  view.value = currentView
}

// 切换场景时同步可选机位和控件，并为下一轮渲染设置起始姿态。
function configureScene() {
  world.disabled = pressure.checked
  element('#world-note').hidden = !geographic()
  element('#dusk-option').hidden = geographic()
  clock.hidden = !geographic()
  views = tourViews(geographic(), engine)
  description.textContent = '挑选街区自由浏览，或沿滨海、商业街与公园巡游。'
  element('#tour-controls').hidden = false
  viewport.dataset.navigation = 'true'
  viewport.setAttribute('aria-describedby', 'manual-help')
  view.replaceChildren(...views.map((item, index) =>
    new Option(item.label, String(index))))
  const initialView = selectInitialView(views, geographic(), query.get('view'), panorama.checked, pressure.checked)
  view.value = String(initialView)
  pose = views[initialView]
}

// 把当前加载、渲染和交互采样汇总成可导出的对比记录。
function collect(run?: ReturnType<typeof startPlayback>) {
  return report.snapshot({
    canvas: renderer?.canvas,
    geographic: geographic(),
    routeName: pressure.checked ? '多街区' : panorama.checked ? '全城巡游' : '港湾街',
    engine,
    delay: delay.checked,
    lighting: geographic() ? readout.value : dusk.checked ? 'dusk' : 'daylight',
    nightLights: geographic() && nightLights.checked,
    reflection: supportsReflection() && reflection.checked,
    enhanced: enhanced.checked,
    pressure: pressure.checked,
    walking,
    adaptive: adaptive.checked,
    scaleChanges,
    view: view.selectedOptions[0]?.text ?? null,
    pose,
    frame,
    routeStops,
  }, run)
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

// 在相同的页面层记录各引擎的可见内容、首帧耗时和逐段播放数据。
function observeFrame(now: number, segment: number) {
  if (!renderer) return
  frame = renderer.draw(pose)
  viewport.dataset.engine = frame.handoff?.engine ?? defaultEngine()
  const names = frame.content.join(',')
  if (viewport.dataset.content !== names) viewport.dataset.content = names
  if (report.observeFrame(frame, now, segment, engine, manualMode, playback)) {
    capture.disabled = false
    exportButton.disabled = false
    play.disabled = false
    manual.disabled = false
    cameraControls.disabled = false
  }
  retry.hidden = !frame.failures.length
}

// 路线回放和手动导航共同更新 pose，渲染器只接收最终相机姿态。
function tick(now: number) {
  if (!renderer) return
  let routeFrame: ReturnType<typeof sampleRoute> | undefined
  if (playback) {
    routeFrame = sampleRoute(routeStops(), (now - playback.startedAt) / 1000)
    pose = routeFrame.pose
  } else if (manualMode) {
    navigation.tick(now - lastTick)
  }
  // 按时间窗口估算帧率，低帧率时降分辨率，达到较高阈值后再升回。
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
  else if (report.ready) show(caption)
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

// 每次换场景或引擎都开启一轮独立加载，取消上轮请求并重置对比采样。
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
  resolutionScale = 1
  scaleCheckAt = loadingAt
  scaleIntervals = []
  scaleChanges = []
  lastTick = 0
  report.reset(loadingAt)
  performance.setResourceTimingBufferSize(2000)
  show('正在加载场景…')
  try {
    const adapter = engine === 'cesium' ? await import('./rendering/cesium/cesiumRenderer')
      : engine === 'three' ? await import('./rendering/three/threeRenderer') : await import('./rendering/hybridRenderer')
    request.signal.throwIfAborted()
    const created = await adapter.createRenderer(viewport, {
      example,
      world: geographic(),
      delay: example === 'tour' && delay.checked,
      pressure: example === 'tour' && pressure.checked,
      hd: example === 'tour' && hd.checked,
      recording: query.get('record') === '1',
    }, request.signal)
    // 动态导入和创建期间可能又切了场景，迟到的实例立即释放。
    if (request.signal.aborted) {
      created.dispose()
      return
    }
    renderer = created
    renderer.nightLights?.(geographic() && nightLights.checked)
    applyLighting()
    renderer.reflection(supportsReflection() && reflection.checked)
    renderer.enhance?.(example === 'tour' && enhanced.checked)
    animation = requestAnimationFrame(tick)
  } catch (error) {
    if (!request.signal.aborted) fail(error)
  }
}

for (const input of document.querySelectorAll<HTMLInputElement>('input[name="engine"]')) {
  input.checked = input.value === engine
  input.addEventListener('change', () => {
    engine = input.value as Engine
    if (geographic()) {
      const previous = pose
      const selected = view.value
      configureScene()
      if (engine !== 'three' || (inCity(previous.position) && previous.position[2] <= 500)) {
        pose = previous
        if (selected === currentView) useCurrentView()
        else view.value = selected
      }
    }
    void load()
  })
}

view.addEventListener('change', () => {
  const selected = views[Number(view.value)]
  if (!selected) return
  resetPlayback()
  setManual(false)
  setWalking(false)
  evidence = undefined
  showSummary()
  pose = selected
  report.inspect()
})

function applyLighting() {
  const minutes = skyTime.valueAsNumber
  readout.value = [Math.floor(minutes / 60), minutes % 60].map(value =>
    String(value).padStart(2, '0')).join(':')
  skyTime.setAttribute('aria-valuetext', readout.value)
  for (const preset of presets) preset.setAttribute('aria-pressed', String(preset.dataset.minute === skyTime.value))
  if (geographic()) renderer?.dusk(minutes >= 1020 || minutes < 390, minutes)
  else renderer?.dusk(dusk.checked)
}

function lightingChanged() {
  applyLighting()
  evidence = undefined
  showSummary()
  report.resetFixedSamples()
}
dusk.addEventListener('change', lightingChanged)
nightLights.addEventListener('change', () => {
  renderer?.nightLights?.(nightLights.checked)
  lightingChanged()
})
skyTime.addEventListener('input', lightingChanged)
for (const preset of presets) {
  preset.addEventListener('click', () => {
    skyTime.value = preset.dataset.minute!
    lightingChanged()
  })
}
reflection.addEventListener('change', () => {
  renderer?.reflection(reflection.checked)
  evidence = undefined
  showSummary()
  report.resetFixedSamples()
})
enhanced.checked = query.get('enhanced') === '1'
enhanced.addEventListener('change', () => {
  renderer?.enhance?.(enhanced.checked)
  evidence = undefined
  showSummary()
  report.resetFixedSamples()
})
pressure.checked = query.get('pressure') === '1'
world.addEventListener('change', () => {
  setWalking(false)
  configureScene()
  void load()
})
panorama.checked = query.get('panorama') !== '0'
panorama.addEventListener('change', () => {
  evidence = undefined
  showSummary()
})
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
  report.resetFixedSamples()
})
dusk.checked = example === 'tour' && query.get('daylight') !== '1'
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
  view.value = routeStops() === cityRoute ? '1' : '0'
  pose = routeStops()[0]
  report.resetFixedSamples()
  playback = startPlayback(routeStops())
  play.textContent = '停止回放'
  dusk.disabled = true
  clock.disabled = true
  reflection.disabled = true
  enhanced.disabled = true
  pressure.disabled = true
  panorama.disabled = true
  hd.disabled = true
})
manual.addEventListener('click', () => {
  if (walking) {
    setWalking(false)
    navigation.reset()
    return
  }
  if (beginManual()) {
    pose = enterWalk(geographic() && (!inCity(pose.position) || pose.position[2] > 500) ? cityViews[3] : pose)
    setWalking(true)
    viewport.focus({ preventScroll: true })
  }
})

// 把输入事件计算出的相机姿态接回页面状态，供下一帧渲染。
const navigation = bindManualNavigation(viewport, cameraControls, {
  start: beginManual,
  walking: () => walking,
  extent: () => geographic() && engine !== 'three' && !walking ? worldExtent : pressure.checked ? 2470 : 490,
  getPose: () => pose,
  setPose(next) {
    if (next.position.some((value, index) => value !== pose.position[index]) || next.heading !== pose.heading || next.pitch !== pose.pitch) {
      report.recordInteraction()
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

const dock = bindDockScene(() => {
  release()
  resetPlayback()
  setManual(false)
  setWalking(false)
}, () => void load())

addEventListener('pagehide', event => {
  if (!event.persisted) {
    dock.dispose()
    release()
  }
})

configureScene()
if (requestedExample === 'dock') void dock.open()
else void load()
