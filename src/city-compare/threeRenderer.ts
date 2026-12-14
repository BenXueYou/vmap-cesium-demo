import {
  Box3,
  BasicShadowMap,
  Color,
  DirectionalLight,
  Frustum,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  NoToneMapping,
  type Object3D,
  PerspectiveCamera,
  Scene,
  SpotLight,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { TilesRenderer } from '3d-tiles-renderer'
import type { Tile } from '3d-tiles-renderer/core'
import { createPuddleReflection } from './puddleReflection'
import { asset, streetLighting, tourTiles, type CityRenderer, type Settings } from './renderer'
import { hasStreetDetail } from './tileNavigation'
import {
  direction,
  far,
  near,
  verticalFov,
  type Position,
} from './route'

interface Chunk {
  url: string
  name: string
  object: Group
  bounds: Box3
}

function vector([east, north, up]: Position) {
  return new Vector3(east, up, -north)
}

function freeMeshes(group: Group) {
  const textures = new Set<Texture>()
  group.traverse(object => {
    if (!(object instanceof Mesh)) return
    object.geometry.dispose()
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) textures.add(value)
      }
      material.dispose()
    }
  })
  for (const texture of textures) {
    texture.dispose()
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
  }
}

export async function createRenderer(host: HTMLElement, settings: Settings, signal: AbortSignal): Promise<CityRenderer> {
  const renderer = new WebGLRenderer({ antialias: false, alpha: false, preserveDrawingBuffer: settings.recording })
  renderer.setPixelRatio(1)
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NoToneMapping
  renderer.info.autoReset = false
  renderer.shadowMap.type = BasicShadowMap
  const scene = new Scene()
  const background = new Color()
  scene.background = background
  const ambient = new HemisphereLight('#e8f2ff', '#948072', 1.22)
  scene.add(ambient)
  const sun = new DirectionalLight()
  sun.position.copy(vector([-4, -8, 12]))
  sun.position.multiplyScalar(5)
  sun.target.position.copy(vector([-8, -3, 0]))
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 24, bottom: -24, far: 125 })
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.025
  scene.add(sun)
  scene.add(sun.target)
  const storefrontWash = new SpotLight('#ffc187', 0, 9, 0.78, 0.62)
  storefrontWash.position.copy(vector([-8.28, -0.28, 3.45]))
  storefrontWash.target.position.copy(vector([-9.80, -2.82, 0]))
  if (settings.example !== 'model') scene.add(storefrontWash, storefrontWash.target)
  const camera = new PerspectiveCamera(verticalFov, 1, near, far)
  const loader = new GLTFLoader()
  const frustum = new Frustum()
  const viewProjection = new Matrix4()
  const activeChunks = new Set<Chunk>()
  const failures = new Set<string>()
  const visibleTiles = new Map<Tile, string>()
  const tiles = settings.example === 'tour' ? new TilesRenderer(tourTiles(settings)) : undefined
  function enableShadows(object: Object3D) {
    object.traverse(child => {
      if (child instanceof Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
  }
  if (tiles) {
    const ecefToScene = new Matrix4().set(
      0, 1, 0, 0,
      1, 0, 0, -6378137,
      0, 0, -1, 0,
      0, 0, 0, 1,
    )
    tiles.group.matrix.copy(ecefToScene)
    tiles.group.matrixAutoUpdate = false
    scene.add(tiles.group)
    tiles.setCamera(camera)
    tiles.errorTarget = 16
    tiles.lruCache.minBytesSize = 24 * 1024 * 1024
    tiles.lruCache.maxBytesSize = 48 * 1024 * 1024
    tiles.addEventListener('load-error', ({ url }) => failures.add(String(url)))
    tiles.addEventListener('load-model', ({ scene: model }) => enableShadows(model))
    tiles.addEventListener('tile-visibility-change', ({ tile, visible }) => {
      if (!visible) { visibleTiles.delete(tile); return }
      const uri = tile.content?.uri
      if (uri) visibleTiles.set(tile, new URL(uri, location.href).pathname.split('/').at(-1) ?? uri)
    })
  }
  const canvas = renderer.domElement
  host.append(canvas)
  let disposed = false
  let mirror: ReturnType<typeof createPuddleReflection> | undefined
  let reflectionEnabled = false
  let evening = false
  let enhanced = false
  let scale = 1

  function attach(chunk: Chunk) {
    enableShadows(chunk.object)
    activeChunks.add(chunk)
    scene.add(chunk.object)
  }

  function evict(chunk: Chunk) {
    activeChunks.delete(chunk)
    scene.remove(chunk.object)
    freeMeshes(chunk.object)
  }

  async function load(names: string[], request: AbortSignal, delayed = false): Promise<Chunk[]> {
    const results = await Promise.allSettled(names.map(async name => {
      const url = asset(name, delayed)
      try {
        const response = await fetch(url, { signal: request })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const bytes = await response.arrayBuffer()
        const gltf = await loader.parseAsync(bytes, url)
        if (request.aborted) {
          freeMeshes(gltf.scene)
          request.throwIfAborted()
        }
        failures.delete(url)
        return {
          name,
          url,
          object: gltf.scene,
          bounds: new Box3().setFromObject(gltf.scene),
        }
      } catch (error) {
        if (!request.aborted) failures.add(url)
        throw error
      }
    }))
    const chunks = results.flatMap(result =>
      result.status === 'fulfilled' ? [result.value] : [])
    const rejected = results.find(result =>
      result.status === 'rejected')
    if (rejected || request.aborted) {
      chunks.forEach(chunk => freeMeshes(chunk.object))
      if (rejected) throw rejected.reason
      request.throwIfAborted()
    }
    return chunks
  }

  function dispose() {
    if (disposed) return
    disposed = true
    tiles?.dispose()
    sun.shadow.dispose()
    activeChunks.forEach(evict)
    if (mirror) {
      mirror.geometry.dispose()
      mirror.dispose()
    }
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
    signal.removeEventListener('abort', dispose)
  }
  signal.addEventListener('abort', dispose, { once: true })
  try {
    if (settings.example === 'model') {
      const ending = settings.unbatched ? '-unbatched.glb' : '.glb'
      const chunks = await load([`west${ending}`, `east${ending}`], signal)
      chunks.forEach(attach)
    } else if (!tiles) {
      const chunks = await load(['corner.glb'], signal)
      chunks.forEach(attach)
    }
  } catch (error) {
    dispose()
    throw error
  }

  return {
    canvas,
    draw(pose) {
      const width = Math.max(1, Math.round((settings.hd ? 1920 : host.clientWidth) * scale))
      const height = Math.max(1, Math.round((settings.hd ? 1080 : host.clientHeight) * scale))
      if (canvas.width !== width || canvas.height !== height) {
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      }
      camera.position.copy(vector(pose.position))
      camera.lookAt(camera.position.clone().add(vector(direction(pose))))
      camera.updateMatrixWorld()
      if (tiles) {
        tiles.setResolutionFromRenderer(camera, renderer)
        tiles.update()
      }
      const tileNames = [...new Set(visibleTiles.values())]
      const storefrontVisible = !tiles || hasStreetDetail(tileNames)
      if (mirror) mirror.visible = reflectionEnabled && storefrontVisible
      storefrontWash.intensity = evening && storefrontVisible && (enhanced || !tiles) ? 54 : 0
      sun.castShadow = enhanced && storefrontVisible && pose.position[2] < 34
      frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      renderer.info.reset()
      renderer.render(scene, camera)
      return {
        content: tiles ? tileNames : [...activeChunks].filter(chunk =>
          chunk.object.visible && frustum.intersectsBox(chunk.bounds)).map(chunk =>
          chunk.name),
        failures: [...failures],
        drawCalls: renderer.info.render.calls,
        memory: tiles && 'cachedBytes' in tiles.lruCache && typeof tiles.lruCache.cachedBytes === 'number'
          ? { bytes: tiles.lruCache.cachedBytes, scope: '3DTilesRendererJS 瓦片缓存估算' } : null,
      }
    },
    dusk(active) {
      const light = active ? streetLighting.dusk : streetLighting.daylight
      background.set(light.background)
      sun.color.set(light.sun)
      sun.intensity = light.intensity
      ambient.intensity = active ? 0.64 : 1.22
      evening = active
    },
    reflection(active) {
      reflectionEnabled = active
      if (!active && !mirror) return
      if (!mirror) {
        mirror = createPuddleReflection()
        scene.add(mirror)
      }
    },
    enhance(active) {
      enhanced = active
      renderer.shadowMap.enabled = active
    },
    scale(value) { scale = value },
    dispose,
  }
}
