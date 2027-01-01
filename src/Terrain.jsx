import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { SITE, PLACE, W_BOTTOM, H_LEFT } from './cabinData.js'
import { invalidate } from '@react-three/fiber'
import { TrueColorMaterial, LAMPLESS, SPOTLESS } from './materials'
import { grassTexture } from './floorTiles'
import dataUrl from './assets/terrain.bin?url'
import mapUrl from './assets/terrain.jpg'

// The real land around the house out to 30 km, turned to the house's own axes (world
// coords, house at the origin): heights from the public Copernicus sheets (30 m grid), forest,
// meadow and town from ESA WorldCover (10 m). Trees and houses stand where the map has
// forest and buildings; their own shapes are made up.
// Heights are stored in rings: N directions × M distances, evenly in log distance.
// The nearest neighbors, from two photos taken about 20 m behind the house before it was built
// (directions by the skyline, about ±2°; distances ±15%).
const NEIGHBORS = [
  { at: [-74, 70], turn: 5.51, w: 12, d: 9, h: 4.6, roof: 4.6, walls: '#d9a64e', tiles: '#a83c28' },   // red roof, ochre walls
  { at: [-30, 116], turn: 5.97, w: 14, d: 11, h: 3, roof: 3.2, walls: '#e3cf86', tiles: '#5a4238' },   // brown roof
  { at: [-61, 84], turn: 5.66, w: 12, d: 5, h: 2.4, roof: 1.8, walls: '#a86a50', tiles: '#94523c' },   // low outbuilding
  { at: [-56, 74], turn: 5.65, w: 5, d: 4, h: 2.2, roof: 1.4, walls: '#8f3d30', tiles: '#b0402e' },   // red pavilion
  { at: [-77, 181], turn: 5.86, w: 10, d: 9, h: 3.4, roof: 4, walls: '#c9a27c', tiles: '#8f4a35' },
  { at: [-31, 216], turn: 6.09, w: 10, d: 9, h: 3.4, roof: 3.6, walls: '#d8b48c', tiles: '#a0503a' },
  { at: [-45, 223], turn: 6.05, w: 14, d: 9, h: 5, roof: 0.5, walls: '#e9e7e2', tiles: '#c9c7c2' },   // flat white
  { at: [-143, 112], turn: 5.41, w: 12, d: 9, h: 3, roof: 4, walls: '#c9a98a', tiles: '#9c4a34' },
  { at: [-164, 109], turn: 5.34, w: 8, d: 8, h: 4, roof: 3.5, walls: '#e8e2d6', tiles: '#a0503a' },
]
// The three power poles beside the road with one cable along them: the first is on the satellite
// picture and both photos, the other two on one photo.
const POLES = [[-5.9, 28], [-55.5, 45.3], [-99.3, 53.6]]
const POLE_TOP = 8, SAG = 0.9

const TAU = 2 * Math.PI, MAP_R0 = 60                  // the picture starts at 60 m
const NEAR = 21                                        // rings drawn as grass (to ~75 m); beyond, the picture

// The ground is level around the house and takes up the real slope from here on.
const level = r => { const t = Math.min(1, Math.max(0, (r - 9) / 14)); return t * t * (3 - 2 * t) }

const TWIN = [PLACE.twin.cx - W_BOTTOM / 2, PLACE.twin.cy - H_LEFT / 2]

function read(buffer) {
  const [N, M, R0, R1, trees, houses] = new Uint16Array(buffer, 0, 6)
  const v = new Int16Array(buffer, 12), H = v.subarray(0, N * M)
  const step = Math.log(R1 / R0) / (M - 1)
  // height of the ground at world x, z
  const land = (x, z) => {
    const r = Math.max(R0, Math.hypot(x, z)), a = ((Math.atan2(z, x) / TAU + 1) % 1) * N, b = Math.min(M - 1.001, Math.log(r / R0) / step)
    const i = Math.floor(a) % N, j = Math.floor(b), f = a - Math.floor(a), g = b - j, k = (i + 1) % N
    const h = (H[j * N + i] * (1 - f) + H[j * N + k] * f) * (1 - g) + (H[(j + 1) * N + i] * (1 - f) + H[(j + 1) * N + k] * f) * g
    return SITE.ground + h / 10 * level(Math.hypot(x, z))
  }
  // a level spot for the house behind, too
  const [tx, tz] = TWIN, spot = land(tx, tz)
  const at = (x, z) => {
    const t = Math.min(1, Math.max(0, (Math.hypot(x - tx, z - tz) - 10) / 8))
    return t < 1 ? spot + (land(x, z) - spot) * t * t * (3 - 2 * t) : land(x, z)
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

// Saddle roof over a unit box: ridge along x, 1 high, standing on y = 1 (or 0).
function gable(y = 1) {
  const s = new THREE.Shape([[-0.56, 0], [0.56, 0], [0, 0.85]].map(p => new THREE.Vector2(...p)))
  return new THREE.ExtrudeGeometry(s, { depth: 1.08, bevelEnabled: false }).translate(0, y, -0.54).rotateY(Math.PI / 2)
}

function Neighbors({ at }) {
  const roofShape = useMemo(() => gable(0), [])
  const cables = useMemo(() => POLES.slice(1).map((b, i) => {
    const a = POLES[i], ya = at(...a) + POLE_TOP - 0.25, yb = at(...b) + POLE_TOP - 0.25
    const points = Array.from({ length: 17 }, (_, k) => {
      const t = k / 16
      return new THREE.Vector3(a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t - SAG * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t)
    })
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.035, 5)
  }), [at])
  return (
    <>
      {NEIGHBORS.map(n => (
        <group key={n.at.join()} position={[n.at[0], at(...n.at), n.at[1]]} rotation={[0, n.turn, 0]}>
          <mesh position={[0, n.h / 2 - 1, 0]} raycast={() => null}><boxGeometry args={[n.w, n.h + 2, n.d]} /><TrueColorMaterial color={n.walls} fill={0.2} roughness={1} {...LAMPLESS} /></mesh>
          <mesh geometry={roofShape} position={[0, n.h, 0]} scale={[n.w, n.roof / 0.85, n.d]} raycast={() => null}><TrueColorMaterial color={n.tiles} fill={0.2} roughness={1} {...LAMPLESS} /></mesh>
        </group>
      ))}
      {cables.map((g, i) => <mesh key={i} geometry={g} raycast={() => null}><meshBasicMaterial color="#26272a" /></mesh>)}
      {POLES.map(p => (
        <mesh key={p.join()} position={[p[0], at(...p) + POLE_TOP / 2 - 0.3, p[1]]} raycast={() => null}><boxGeometry args={[0.28, POLE_TOP + 0.6, 0.28]} /><TrueColorMaterial color="#b9b5ac" fill={0.2} roughness={1} {...LAMPLESS} /></mesh>
      ))}
    </>
  )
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
  o.scale.set(9 + rand(1) * 5, 3 + rand(2) * 3, 7 + rand(3) * 3); o.rotation.y = rand(4) * 3.14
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

// The blocks of flats in the middle of the town: four floors, flat roofs.
const block = (o, rand, c) => {
  o.scale.set(28 + rand(1) * 22, 12, 11); o.rotation.y = 0.5 + (rand(2) < 0.3 ? 1.57 : 0)
  c.setScalar(0.85 + rand(3) * 0.15)
}

// The meadow near the house: blades of grass, in patches much larger than the texture so
// that it does not show its repeats, turning into the picture of the land farther out.
function meadowShader(lamps, picture, R1) {
  return {
    onBeforeCompile: shader => {
      lamps.onBeforeCompile(shader)
      shader.uniforms.picture = { value: picture }
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform sampler2D picture;\nvoid main() {')
        .replace('#include <map_fragment>', `
  vec3 grass = texture2D( map, vMapUv ).rgb;
  vec3 patches = textureLod( map, mat2( 0.8, -0.6, 0.6, 0.8 ) * vMapUv * 0.17, 5.0 ).rgb, mean = textureLod( map, vMapUv, 10.0 ).rgb;
  vec3 broad = textureLod( map, mat2( 0.3, 0.95, -0.95, 0.3 ) * vMapUv * 0.045, 6.0 ).rgb;
  grass *= pow( patches / mean, vec3( 1.6 ) ) * pow( broad / mean, vec3( 1.6 ) );
  vec2 at = vMapUv * 6.0; float away = length( at );
  if ( away > 58.0 ) {
    vec2 uv = vec2( fract( atan( at.y, at.x ) / ${TAU.toFixed(6)} + 1.0 ), 1.0 - log( max( away, ${MAP_R0.toFixed(1)} ) / ${MAP_R0.toFixed(1)} ) / ${Math.log(R1 / MAP_R0).toFixed(6)} );
    grass = mix( grass, textureLod( picture, uv, 0.0 ).rgb, smoothstep( 58.0, 74.0, away ) );
  }
  diffuseColor.rgb *= grass;`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= grass;')
    },
    customProgramCacheKey: () => 'meadow' + lamps.customProgramCacheKey(),
  }
}

const LAMP_REACH = 13        // m from the middle of the house; no lamp shines farther

export default function Terrain({ terrain, night }) {
  const { near, far } = useMemo(() => {
    const { R0, R1, M, step } = terrain
    const r = j => R0 * Math.exp(j * step)
    const inner = [0.01, 6, ...Array.from({ length: NEAR + 14 }, (_, j) => r(j))]          // to ~75 m
    const outer = Array.from({ length: M - NEAR - 13 }, (_, k) => r(k + NEAR + 13))
    outer[outer.length - 1] = R1
    const near = rings(terrain, inner, false)
    const reach = inner.findIndex(v => v >= LAMP_REACH) * terrain.N * 6          // light from the windows falls up to here
    near.addGroup(0, reach, 0); near.addGroup(reach, near.index.count - reach, 1)
    return { near, far: rings(terrain, outer, true) }
  }, [terrain])
  // every 40th house of the flat part
  const blocks = useMemo(() => terrain.houses.filter(([x, z], i) => i % 40 === 0 && Math.hypot(x, z) > 850 && Math.hypot(x, z) < 1700 && terrain.at(x, z) < -58), [terrain])
  const map = useMemo(() => {
    const t = new THREE.TextureLoader().load(mapUrl, () => invalidate())
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.anisotropy = 8
    return t
  }, [])
  const meadow = useMemo(() => [meadowShader(SPOTLESS, map, terrain.R1), meadowShader(LAMPLESS, map, terrain.R1)], [map, terrain])
  const shapes = useMemo(() => ({
    tree: mergeGeometries([[0, 4.6, 0, 3.6], [1.6, 7.2, 0.6, 2.7], [-1.3, 6.6, -1.0, 2.6]].map(([x, y, z, s]) =>
      ragged(new THREE.IcosahedronGeometry(s, 1)).translate(x, y, z))),
    walls: new THREE.BoxGeometry(1, 1.6, 1).translate(0, 0.2, 0),        // some of it below ground
    roof: gable(),
    block: new THREE.BoxGeometry(1, 1.2, 1).translate(0, 0.4, 0),
  }), [])
  return (
    <>
      {night && <TownLights terrain={terrain} />}
      <mesh name="mirrored" geometry={near} receiveShadow raycast={() => null}>
        <TrueColorMaterial attach="material-0" map={grassTexture()} fill={0.25} roughness={1} {...meadow[0]} />
        <TrueColorMaterial attach="material-1" map={grassTexture()} fill={0.25} roughness={1} {...meadow[1]} />
      </mesh>
      <mesh name="mirrored" geometry={far} raycast={() => null}><TrueColorMaterial map={map} fill={0.25} roughness={1} {...LAMPLESS} /></mesh>
      <Many geometry={shapes.tree} at={terrain.at} list={terrain.trees} place={tree}><TrueColorMaterial color="#42592f" fill={0.15} roughness={1} {...LAMPLESS} /></Many>
      <Neighbors at={terrain.at} />
      <Many geometry={shapes.block} at={terrain.at} list={blocks} place={block}><TrueColorMaterial color="#e6e0d4" fill={0.2} roughness={1} {...LAMPLESS} /></Many>
      <Many geometry={shapes.walls} at={terrain.at} list={terrain.houses} place={house}><TrueColorMaterial color="#d8d0c0" fill={0.2} roughness={1} {...LAMPLESS} /></Many>
      <Many geometry={shapes.roof} at={terrain.at} list={terrain.houses} place={roof}><TrueColorMaterial color="#ffffff" fill={0.05} roughness={1} {...LAMPLESS} /></Many>
    </>
  )
}
