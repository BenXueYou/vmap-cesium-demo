import {
  Box3,
  Color,
  DirectionalLight,
  Frustum,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector3,
  WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { asset, type CityRenderer, type Settings } from './renderer'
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
  const renderer = new WebGLRenderer({ antialias: false, alpha: false })
  renderer.setPixelRatio(1)
  renderer.outputColorSpace = SRGBColorSpace
  renderer.toneMapping = NoToneMapping
  renderer.info.autoReset = false
  const scene = new Scene()
  scene.background = new Color('#b0c4c8')
  scene.add(new HemisphereLight('#e8f2ff', '#948072', 1.22))
  const sun = new DirectionalLight('#ffffff', 2.0)
  sun.position.copy(vector([-4, -8, 12]))
  scene.add(sun)
  const camera = new PerspectiveCamera(verticalFov, 1, near, far)
  const loader = new GLTFLoader()
  const frustum = new Frustum()
  const viewProjection = new Matrix4()
  const activeChunks = new Set<Chunk>()
  const failures = new Set<string>()
  const canvas = renderer.domElement
  host.append(canvas)
  let disposed = false
  let fineRequest: AbortController | undefined
  let fallback: Chunk | undefined
  let fine: Chunk[] | undefined
  let nextAttempt = 0
  let farSince: number | undefined
  let mirror: Reflector | undefined

  function attach(chunk: Chunk) {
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
    fineRequest?.abort()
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
    if (settings.example === 'tour') {
      const chunks = await load(['coarse.glb', 'district.glb'], signal)
      fallback = chunks[0]
      chunks.forEach(attach)
    } else if (settings.example === 'model') {
      const ending = settings.unbatched ? '-unbatched.glb' : '.glb'
      const chunks = await load([`west${ending}`, `east${ending}`], signal)
      chunks.forEach(attach)
    } else {
      const chunks = await load(['corner.glb'], signal)
      chunks.forEach(attach)
    }
  } catch (error) {
    dispose()
    throw error
  }

  function updateStreet() {
    if (!fallback) return
    const distance = fallback.bounds.distanceToPoint(camera.position)
    const now = performance.now()
    if (distance < 43 && !fine && !fineRequest && now >= nextAttempt) {
      const request = new AbortController()
      fineRequest = request
      void load(['west.glb', 'east.glb'], request.signal, settings.delay)
        .then(chunks => {
          if (disposed || request.signal.aborted) {
            chunks.forEach(chunk => freeMeshes(chunk.object))
            return
          }
          fine = chunks
          chunks.forEach(attach)
        })
        .catch(() => {
          nextAttempt = performance.now() + 2500
        })
        .finally(() => {
          fineRequest = undefined
        })
    }
    if (distance > 58) {
      farSince ??= now
      if (now - farSince > 4000) {
        fineRequest?.abort()
        fine?.forEach(evict)
        fine = undefined
      }
    } else {
      farSince = undefined
    }
    const fineVisible = !!fine && distance <= 58
    fallback.object.visible = !fineVisible
    fine?.forEach(chunk => {
      chunk.object.visible = fineVisible
    })
  }

  return {
    canvas,
    draw(pose) {
      const width = Math.max(1, host.clientWidth)
      const height = Math.max(1, host.clientHeight)
      if (canvas.width !== width || canvas.height !== height) {
        renderer.setSize(width, height, false)
        camera.aspect = width / height
        camera.updateProjectionMatrix()
      }
      camera.position.copy(vector(pose.position))
      camera.lookAt(camera.position.clone().add(vector(direction(pose))))
      camera.updateMatrixWorld()
      updateStreet()
      frustum.setFromProjectionMatrix(viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
      renderer.info.reset()
      renderer.render(scene, camera)
      return {
        content: [...activeChunks].filter(chunk =>
          chunk.object.visible && frustum.intersectsBox(chunk.bounds)).map(chunk =>
          chunk.name),
        failures: [...failures],
        drawCalls: renderer.info.render.calls,
        memory: null,
      }
    },
    reflection(active) {
      if (!active && !mirror) return
      if (!mirror) {
        mirror = new Reflector(new PlaneGeometry(1.61, 0.59), {
          color: '#718f8e',
          textureWidth: 512,
          textureHeight: 256,
          multisample: 0,
        })
        mirror.rotation.x = -Math.PI / 2
        mirror.position.copy(vector([-9.23, -2.65, 0.17]))
        scene.add(mirror)
      }
      mirror.visible = active
    },
    dispose,
  }
}
