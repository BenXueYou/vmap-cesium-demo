import { createRenderer as createCesium } from './cesiumRenderer'
import type { CityRenderer, Frame, Settings } from './renderer'
import { hasCityCoverage, hasStreetDetail, hybridTarget } from './tileNavigation'

export async function createRenderer(host: HTMLElement, settings: Settings, signal: AbortSignal): Promise<CityRenderer> {
  if (settings.example !== 'tour') {
    const { createRenderer: createThree } = await import('./threeRenderer')
    signal.throwIfAborted()
    return createThree(host, settings, signal)
  }

  const layer = () => {
    const element = document.createElement('div')
    element.className = 'render-layer'
    host.append(element)
    return element
  }
  const cityLayer = layer()
  const streetLayer = layer()
  streetLayer.style.visibility = 'hidden'
  const city = await createCesium(cityLayer, settings, signal).catch(error => {
    cityLayer.remove()
    streetLayer.remove()
    throw error
  })
  let street: CityRenderer | undefined
  let pending: AbortController | undefined
  let active: 'cesium' | 'three' = 'cesium'
  let disposed = false
  let dusk = false
  let reflection = false
  let enhanced = false
  let streetFailed = false
  let farSince: number | undefined
  let requestedAt: number | undefined
  let startedAt: number | undefined
  let handoffMs: number | undefined
  let transitions = 0
  let cityBytes: number | null = null
  let scale = 1
  let lastThreeFrame: Frame | undefined

  function unloadStreet() {
    pending?.abort()
    pending = undefined
    street?.dispose()
    street = undefined
  }

  function preload() {
    const request = new AbortController()
    pending = request
    startedAt = performance.now()
    void import('./threeRenderer').then(async adapter => {
      request.signal.throwIfAborted()
      const renderer = await adapter.createRenderer(streetLayer, settings, request.signal)
      if (request.signal.aborted) {
        renderer.dispose()
        return
      }
      street = renderer
      street.dusk(dusk)
      street.reflection(reflection)
      street.enhance?.(enhanced)
      street.scale(scale)
    }).catch(error => {
      if (request.signal.aborted) return
      console.error(error)
      streetFailed = true
      unloadStreet()
    }).finally(() => {
      if (pending === request) pending = undefined
    })
  }

  function show(engine: typeof active) {
    if (engine === active) return
    active = engine
    transitions++
    cityLayer.style.visibility = active === 'cesium' ? 'visible' : 'hidden'
    streetLayer.style.visibility = active === 'three' ? 'visible' : 'hidden'
    handoffMs = requestedAt === undefined ? undefined : Math.round(performance.now() - requestedAt)
    requestedAt = undefined
  }

  function dispose() {
    if (disposed) return
    disposed = true
    unloadStreet()
    city.dispose()
    cityLayer.remove()
    streetLayer.remove()
    signal.removeEventListener('abort', dispose)
  }
  signal.addEventListener('abort', dispose, { once: true })

  return {
    get canvas() { return active === 'three' && street ? street.canvas : city.canvas },
    draw(pose) {
      const target = hybridTarget(pose, active, settings.pressure)
      const now = performance.now()
      if (target.engine !== active) requestedAt ??= now
      else requestedAt = undefined
      if (target.preload) {
        farSince = undefined
        if (!street && !pending && !streetFailed) preload()
      } else {
        farSince ??= now
        if (active === 'cesium' && now - farSince > 4000) {
          unloadStreet()
          streetFailed = false
        }
      }

      let streetFrame: Frame | undefined
      if (street && (target.preload || active === 'three')) {
        try {
          streetFrame = street.draw(pose)
          if (streetFrame.content.length) lastThreeFrame = streetFrame
        } catch (error) {
          console.error(error)
          streetFailed = true
        }
        streetFailed ||= Boolean(streetFrame?.failures.length)
      }
      const ready = streetFrame && !streetFailed && hasCityCoverage(streetFrame.content) && hasStreetDetail(streetFrame.content)
      const cityFrame = active === 'cesium' || target.engine === 'cesium' || !streetFrame?.content.length || streetFailed
        ? city.draw(pose)
        : undefined
      if (cityFrame) cityBytes = cityFrame.memory?.bytes ?? null
      if (target.engine === 'three' && ready) show('three')
      else if (cityFrame && hasCityCoverage(cityFrame.content) && (target.engine === 'cesium' || streetFailed || !streetFrame?.content.length)) {
        show('cesium')
      }
      if (streetFailed && active === 'cesium') unloadStreet()
      const visible = active === 'three' ? streetFrame ?? lastThreeFrame : cityFrame
      if (!visible) throw new Error('Current renderer has no frame')
      return {
        ...visible,
        failures: [...visible.failures, ...(streetFailed ? ['Three.js 近景'] : [])],
        handoff: {
          engine: active,
          transitions,
          ms: handoffMs ?? null,
          preloadingMs: pending && startedAt !== undefined ? Math.round(now - startedAt) : null,
          overlapping: Boolean(street),
          cesiumBytes: cityBytes,
          threeBytes: streetFrame?.memory?.bytes ?? null,
        },
      }
    },
    dusk(value) { dusk = value; city.dusk(value); street?.dusk(value) },
    reflection(value) { reflection = value; city.reflection(value); street?.reflection(value) },
    enhance(value) { enhanced = value; city.enhance?.(value); street?.enhance?.(value) },
    scale(value) { scale = value; city.scale(value); street?.scale(value) },
    dispose,
  }
}
