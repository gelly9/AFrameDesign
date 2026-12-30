import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Draws everything inside it that looks the same (material and shadow settings) in
// one go, to cut the number of draw calls. For fixed parts only: anything clickable
// (and whatever is inside it) or see-through is left alone. Pass a new `rev` when
// something inside changes (color, parts shown), so that it is merged again.
const SKIP = new Set(['uuid', 'id', 'name', 'version', '_listeners', 'envMap', 'userData', '__r3f'])

function look(material) {
  return Object.keys(material).filter(k => !SKIP.has(k)).map(k => {
    const v = material[k]
    if (typeof v === 'function') return ''
    return `${k}:${v?.isTexture ? v.uuid : v?.isColor ? v.getHexString() : typeof v === 'object' ? JSON.stringify(v) : v}`
  }).join('|')
}

function bake(mesh, toLocal) {
  const src = mesh.geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count
  g.setAttribute('position', src.attributes.position.clone())
  g.setAttribute('normal', src.attributes.normal.clone())
  g.setAttribute('uv', src.attributes.uv ? src.attributes.uv.clone() : new THREE.BufferAttribute(new Float32Array(n * 2), 2))
  g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i))
  const m = new THREE.Matrix4().multiplyMatrices(toLocal, mesh.matrixWorld)
  g.applyMatrix4(m)
  if (m.determinant() < 0) {                               // mirrored part: turn its faces back out
    const a = g.index.array
    for (let i = 0; i < a.length; i += 3) [a[i], a[i + 1]] = [a[i + 1], a[i]]
  }
  return g
}

export default function Merged({ rev = '', children }) {
  const source = useRef(), target = useRef()
  useLayoutEffect(() => {
    const root = source.current, out = target.current
    root.updateWorldMatrix(true, true)
    const toLocal = root.matrixWorld.clone().invert(), groups = new Map()
    const visit = o => {
      if (!o.visible || o.__r3f?.eventCount) return
      if (o.isMesh && !o.isInstancedMesh && o.material.type === 'MeshStandardMaterial'
          && !o.material.transparent && o.geometry.attributes.normal) {
        const key = `${o.castShadow}${o.receiveShadow}${look(o.material)}`
        groups.set(key, [...(groups.get(key) ?? []), o])
      }
      o.children.forEach(visit)
    }
    root.children.forEach(visit)
    const hidden = []
    for (const meshes of groups.values()) {
      // a mesh with children cannot be hidden without hiding them too
      const list = meshes.filter(m => !m.children.length)
      if (list.length < 2) continue
      const parts = list.map(m => bake(m, toLocal)), all = mergeGeometries(parts)
      parts.forEach(p => p.dispose())
      if (!all) continue
      const mesh = new THREE.Mesh(all, list[0].material)
      mesh.castShadow = list[0].castShadow
      mesh.receiveShadow = list[0].receiveShadow
      out.add(mesh)
      list.forEach(m => { m.visible = false; hidden.push(m) })
    }
    return () => {
      hidden.forEach(m => { m.visible = true })
      ;[...out.children].forEach(m => { out.remove(m); m.geometry.dispose() })
    }
  }, [rev])
  return <><group ref={source}>{children}</group><group ref={target} /></>
}
