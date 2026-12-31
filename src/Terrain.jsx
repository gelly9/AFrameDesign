import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SITE } from './cabinData.js'
import { TrueColorMaterial } from './materials'
import { grassTexture } from './floorTiles'
import dataUrl from './assets/terrain.bin?url'
import mapUrl from './assets/terrain.jpg'

// The real land around the house out to 30 km, turned to the house's own axes (world
// coords, house at the origin): heights from the public SRTM sheets (30 m grid), forest,
// meadow and town from ESA WorldCover (10 m). Trees and houses stand where the map has
// forest and buildings; their own shapes are made up.
// Heights are stored in rings: N directions × M distances, evenly in log distance.
const TAU = 2 * Math.PI, MAP_R0 = 60                  // the picture starts at 60 m
const NEAR = 21                                        // rings drawn as grass (to ~36 m); beyond, the picture

// The ground is level around the house and takes up the real slope from here on.
const level = r => { const t = Math.min(1, Math.max(0, (r - 13) / 32)); return t * t * (3 - 2 * t) }

function read(buffer) {
  const [N, M, R0, R1, trees, houses] = new Uint16Array(buffer, 0, 6)
  const v = new Int16Array(buffer, 12), H = v.subarray(0, N * M)
  const step = Math.log(R1 / R0) / (M - 1)
  // height of the ground at world x, z
  const at = (x, z) => {
    const r = Math.max(R0, Math.hypot(x, z)), a = ((Math.atan2(z, x) / TAU + 1) % 1) * N, b = Math.min(M - 1.001, Math.log(r / R0) / step)
    const i = Math.floor(a) % N, j = Math.floor(b), f = a - Math.floor(a), g = b - j, k = (i + 1) % N
    const h = (H[j * N + i] * (1 - f) + H[j * N + k] * f) * (1 - g) + (H[(j + 1) * N + i] * (1 - f) + H[(j + 1) * N + k] * f) * g
    return SITE.ground + h / 10 * level(Math.hypot(x, z))
  }
  const pairs = (from, n) => Array.from({ length: n }, (_, i) => [v[from + 2 * i] / 10, v[from + 2 * i + 1] / 10])
  return { N, M, R0, R1, step, at, trees: pairs(N * M, trees), houses: pairs(N * M + 2 * trees, houses) }
}

let loading
export function useTerrain() {
  const [t, set] = useState(null)
  useEffect(() => {
    let live = true
    loading ??= fetch(dataUrl).then(r => r.arrayBuffer()).then(read)
    loading.then(d => live && set(d))
    return () => { live = false }
  }, [])
  return t
}

// Rings j0..j1 as one mesh; uv either in meters (grass) or on the picture.
function rings({ N, R0, R1, step, at }, radii, picture) {
  const pos = [], uv = [], index = []
  radii.forEach((r, j) => {
    for (let i = 0; i <= N; i++) {
      const a = i / N * TAU, x = r * Math.cos(a), z = r * Math.sin(a)
      pos.push(x, at(x, z), z)
      if (picture) uv.push(i / N, 1 - Math.log(r / MAP_R0) / Math.log(R1 / MAP_R0))
      else uv.push(x / 6, z / 6)
      if (j && i) { const c = j * (N + 1) + i, d = c - N - 1; index.push(d - 1, d, c - 1, d, c, c - 1) }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// Uneven crown instead of a smooth ball (same corner, same shift, so it stays closed).
function ragged(g) {
  const p = g.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const n = Math.sin(v.x * 5.1 + v.y * 3.7) * Math.cos(v.z * 4.3 - v.y * 2.9)
    v.multiplyScalar(1 + n * 0.16); p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

function Many({ geometry, at, list, children, place }) {
  const ref = useRef()
  useLayoutEffect(() => {
    const o = new THREE.Object3D(), c = new THREE.Color()
    list.forEach(([x, z], i) => {
      const rand = k => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s) }
      place(o, rand, c); o.position.set(x, at(x, z), z); o.updateMatrix()
      ref.current.setMatrixAt(i, o.matrix); ref.current.setColorAt(i, c)
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [list, at, place])
  return <instancedMesh ref={ref} args={[geometry, undefined, list.length]} raycast={() => null}>{children}</instancedMesh>
}

// The map does not give heights: kept low (3 to 6 m), so that the town and the hills show.
const tree = (o, rand, c) => {
  const s = 0.32 + rand(1) * 0.22
  o.scale.set(s * (0.9 + rand(2) * 0.4), s * (0.9 + rand(3) * 0.5), s); o.rotation.y = rand(4) * 6
  c.setRGB(0.8 + rand(5) * 0.4, 0.85 + rand(6) * 0.3, 0.8 + rand(7) * 0.3)
}
const house = (o, rand, c) => {
  o.scale.set(8 + rand(1) * 6, 4 + rand(2) * 3, 7 + rand(3) * 3); o.rotation.y = rand(4) * 3.14
  c.setScalar(0.8 + rand(5) * 0.2)
}
const roof = (o, rand, c) => {
  house(o, rand, c)
  rand(6) < 0.6 ? c.set('#9a5a42') : c.set('#5b4a44')
}

// The town by night: windows and street lamps, as soft dots of light. Farther built-up
// land is only on the picture, so the lights end where the houses do (2.4 km).
function TownLights({ terrain }) {
  const { geometry, dot } = useMemo(() => {
    const pos = [], col = [], c = new THREE.Color()
    terrain.houses.forEach(([x, z], i) => {
      const rand = k => { const s = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return s - Math.floor(s) }
      const add = (color, power, h, off) => {
        const X = x + (rand(h) - 0.5) * off, Z = z + (rand(h + 1) - 0.5) * off
        pos.push(X, terrain.at(X, Z) + h, Z)
        c.set(color).multiplyScalar(power); col.push(c.r, c.g, c.b)
      }
      if (rand(1) < 0.8) add(rand(2) < 0.3 ? '#fff1d8' : '#ffc27a', 0.7 + rand(3) * 0.6, 6, 6)
      if (rand(4) < 0.6) add('#ffa24a', 1.1 + rand(5) * 0.7, 9, 26)                             // street lamp
    })
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const g = canvas.getContext('2d'), glow = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    glow.addColorStop(0, 'rgba(255,255,255,1)'); glow.addColorStop(0.22, 'rgba(255,255,255,0.75)')
    glow.addColorStop(0.45, 'rgba(255,255,255,0.16)'); glow.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = glow; g.fillRect(0, 0, 64, 64)
    return {
      geometry: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
        .setAttribute('color', new THREE.Float32BufferAttribute(col, 3)),
      dot: new THREE.CanvasTexture(canvas),
    }
  }, [terrain])
  return (
    <points geometry={geometry} raycast={() => null}>
      <pointsMaterial map={dot} size={7} sizeAttenuation={false} vertexColors toneMapped={false} fog={false}
                      transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  )
}

export default function Terrain({ terrain, night }) {
  const { near, far } = useMemo(() => {
    const { R0, R1, M, step } = terrain
    const r = j => R0 * Math.exp(j * step)
    const inner = [0.01, 6, ...Array.from({ length: NEAR + 14 }, (_, j) => r(j))]          // to ~75 m
    const outer = Array.from({ length: M - NEAR - 13 }, (_, k) => r(k + NEAR + 13))
    outer[outer.length - 1] = R1
    return { near: rings(terrain, inner, false), far: rings(terrain, outer, true) }
  }, [terrain])
  const map = useMemo(() => {
    const t = new THREE.TextureLoader().load(mapUrl)
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  }, [])
  const shapes = useMemo(() => ({
    tree: mergeGeometries([[0, 4.6, 0, 3.6], [1.6, 7.2, 0.6, 2.7], [-1.3, 6.6, -1.0, 2.6]].map(([x, y, z, s]) =>
      ragged(new THREE.IcosahedronGeometry(s, 1)).translate(x, y, z))),
    walls: new THREE.BoxGeometry(1, 1.6, 1).translate(0, 0.2, 0),
    roof: new THREE.CylinderGeometry(0.02, 0.78, 0.7, 4, 1).rotateY(Math.PI / 4).translate(0, 1.33, 0),
  }), [])
  return (
    <>
      {night && <TownLights terrain={terrain} />}
      <mesh geometry={near} receiveShadow raycast={() => null}><TrueColorMaterial map={grassTexture()} fill={0.25} roughness={1} /></mesh>
      <mesh geometry={far} raycast={() => null}><TrueColorMaterial map={map} fill={0.25} roughness={1} /></mesh>
      <Many geometry={shapes.tree} at={terrain.at} list={terrain.trees} place={tree}><TrueColorMaterial color="#42592f" fill={0.15} roughness={1} /></Many>
      <Many geometry={shapes.walls} at={terrain.at} list={terrain.houses} place={house}><TrueColorMaterial color="#d8d0c0" fill={0.2} roughness={1} /></Many>
      <Many geometry={shapes.roof} at={terrain.at} list={terrain.houses} place={roof}><TrueColorMaterial color="#ffffff" fill={0.05} roughness={1} /></Many>
    </>
  )
}
