import { Mesh, MeshStandardMaterial, type Object3D } from 'three'

export function updateWindowMaterials(object: Object3D, intensity: number, patch?: (material: MeshStandardMaterial) => void) {
  object.traverse(child => {
    if (!(child instanceof Mesh))
      return
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) {
      if (!(material instanceof MeshStandardMaterial)) continue
      patch?.(material)
      if (material.emissiveMap) material.emissiveIntensity = intensity
    }
  })
}
