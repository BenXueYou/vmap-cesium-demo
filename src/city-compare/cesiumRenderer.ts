import {
  Axis,
  Cartesian2,
  Cartesian3,
  Cesium3DTileset,
  CesiumWidget,
  Color,
  DirectionalLight,
  Matrix4,
  Model,
  PerspectiveFrustum,
  ShadowMode,
  Transforms,
} from 'cesium'
import { asset, measureDrawCalls, streetLighting, tourTiles, type CityRenderer, type Settings } from './renderer'
import { direction, far, near, origin, verticalFov } from './route'
import { createCesiumPuddle } from './cesiumPuddle'
import 'cesium/Build/Cesium/Widgets/widgets.css'

export async function createRenderer(host: HTMLElement, settings: Settings, signal: AbortSignal): Promise<CityRenderer> {
  const widget = new CesiumWidget(host, {
    baseLayer: false,
    globe: false,
    skyBox: false,
    skyAtmosphere: false,
    scene3DOnly: true,
    useDefaultRenderLoop: false,
    useBrowserRecommendedResolution: true,
    msaaSamples: 1,
    showRenderLoopErrors: false,
    contextOptions: { webgl: { preserveDrawingBuffer: settings.recording ?? false } },
  })
  const { scene, camera, canvas } = widget
  const frame = Transforms.eastNorthUpToFixedFrame(Cartesian3.fromDegrees(...origin))
  const up = Matrix4.multiplyByPointAsVector(frame, Cartesian3.UNIT_Z, new Cartesian3())
  scene.screenSpaceCameraController.enableInputs = false
  scene.highDynamicRange = false
  scene.fog.enabled = false
  const sun = new DirectionalLight({
    direction: Matrix4.multiplyByPointAsVector(frame, new Cartesian3(4, 8, -12), new Cartesian3()),
  })
  scene.light = sun
  const drawCalls = measureDrawCalls(canvas)
  const content: string[] = []
  const failures = new Set<string>()
  let model: Model | undefined
  let tiles: Cesium3DTileset | undefined
  let renderFailure: Error | undefined
  let puddle: ReturnType<typeof createCesiumPuddle> | undefined
  let reflectionEnabled = false
  let evening = false
  let scale = 1

  // Cesium owns imagery/models after attachment. Abort during async creation must
  // dispose the late result separately before it can attach to a destroyed scene.
  const dispose = () => {
    if (!widget.isDestroyed()) widget.destroy()
  }
  signal.addEventListener('abort', dispose, { once: true })
  scene.renderError.addEventListener((_scene, error: Error) => {
    renderFailure = error
  })
  try {
    if (settings.example === 'material') {
      model = await Model.fromGltfAsync({
        url: asset('corner.glb'),
        modelMatrix: frame,
        forwardAxis: Axis.X,
        environmentMapOptions: { enabled: false },
        incrementallyLoadTextures: false,
      })
      if (signal.aborted) {
        model.destroy()
        signal.throwIfAborted()
      }
      model.imageBasedLighting.imageBasedLightingFactor = new Cartesian2(0.55, 0.42)
      scene.primitives.add(model)
      model.errorEvent.addEventListener(error => {
        renderFailure = error
      })
    } else {
      const url = settings.example === 'tour' ? tourTiles(settings) : asset(settings.unbatched ? 'model-unbatched.json' : 'model.json')
      tiles = await Cesium3DTileset.fromUrl(url, {
        maximumScreenSpaceError: 16,
        dynamicScreenSpaceError: false,
        foveatedScreenSpaceError: false,
        cullRequestsWhileMoving: false,
        cacheBytes: 24 * 1024 * 1024,
        maximumCacheOverflowBytes: 24 * 1024 * 1024,
        environmentMapOptions: { enabled: false },
        shadows: ShadowMode.DISABLED,
      })
      if (signal.aborted) {
        tiles.destroy()
        signal.throwIfAborted()
      }
      tiles.imageBasedLighting.imageBasedLightingFactor = new Cartesian2(0.55, 0.42)
      tiles.tileVisible.addEventListener(tile => {
        const url = new URL(tile.content.url, location.href)
        content.push(url.pathname.split('/').pop() ?? url.pathname)
      })
      tiles.tileFailed.addEventListener(({ url }) => {
        failures.add(url)
      })
      scene.primitives.add(tiles)
    }
  } catch (error) {
    dispose()
    throw error
  }

  const frustum = camera.frustum as PerspectiveFrustum
  const fov = verticalFov * Math.PI / 180
  return {
    canvas,
    draw(pose) {
      widget.resolutionScale = (settings.hd ? 1920 / Math.max(1, host.clientWidth) : 1) * scale
      widget.resize()
      const aspect = canvas.width / Math.max(1, canvas.height)
      frustum.aspectRatio = aspect
      frustum.fov = aspect > 1 ? 2 * Math.atan(Math.tan(fov / 2) * aspect) : fov
      frustum.near = near
      frustum.far = far
      camera.setView({
        destination: Matrix4.multiplyByPoint(frame, new Cartesian3(...pose.position), new Cartesian3()),
        orientation: {
          direction: Matrix4.multiplyByPointAsVector(frame, new Cartesian3(...direction(pose)), new Cartesian3()),
          up,
        },
      })
      const [east, north, altitude] = pose.position
      puddle?.(pose, reflectionEnabled && altitude < 9 && Math.abs(east + 10) < 14 && Math.abs(north + 3) < 14, evening)
      content.length = 0
      widget.render()
      if (renderFailure) throw renderFailure
      if (model?.ready) content.push('corner.glb')
      return {
        content: [...content],
        failures: [...failures],
        drawCalls: drawCalls(),
        memory: tiles ? { bytes: tiles.totalMemoryUsageInBytes, scope: 'Cesium 瓦片几何、纹理和批表估算' } : null,
      }
    },
    reflection(active) {
      reflectionEnabled = active
      if (active && !puddle) puddle = createCesiumPuddle(scene, frame)
    },
    enhance(active) {
      scene.shadowMap.enabled = active
      const surface = model ?? tiles
      if (surface) surface.shadows = active ? ShadowMode.ENABLED : ShadowMode.DISABLED
      const ambientOcclusion = scene.postProcessStages.ambientOcclusion
      ambientOcclusion.enabled = active && scene.pickPositionSupported
    },
    scale(value) { scale = value },
    dusk(active) {
      evening = active
      const light = active ? streetLighting.dusk : streetLighting.daylight
      scene.backgroundColor = Color.fromCssColorString(light.background, scene.backgroundColor)
      sun.color = Color.fromCssColorString(light.sun, sun.color)
      sun.intensity = light.intensity
      const lighting = model?.imageBasedLighting ?? tiles?.imageBasedLighting
      if (lighting) lighting.imageBasedLightingFactor = active
        ? new Cartesian2(0.25, 0.21)
        : new Cartesian2(0.55, 0.42)
    },
    dispose() {
      signal.removeEventListener('abort', dispose)
      dispose()
    },
  }
}
