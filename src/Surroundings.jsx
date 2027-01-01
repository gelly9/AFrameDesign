import { useLayoutEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PLACE, W_BOTTOM, H_LEFT, sunDir, skyDir } from './cabinData.js'
import { gravelTexture } from './floorTiles'
import Terrain, { useTerrain } from './Terrain'
import { TrueColorMaterial, LAMPLESS } from './materials'
import { GLASS_LIGHT } from './Glass'

// Everything around the house that differs by day and by night. World coords (the
// house is centered on the origin). `glow` scales the self-lit share of our materials
// (materials.jsx), `env` the light from the environment map.
const LOOK = {
  day:   { top: '#4f86c6', horizon: '#c4d6e4', sun: '#fff1d6', sunAt: sunDir().map(v => v * 20), power: 2.6, ambient: 1.25, sky: '#f1f5ff', earth: '#a89c84', glow: 1, env: 0.5, meadow: '#6f8148', room: '#a39c92' },
  night: { top: '#050a18', horizon: '#16233a', sun: '#9fb8ea', sunAt: skyDir(150, 42).map(v => v * 20), power: 0.35, ambient: 0.30, sky: '#7f8fb5', earth: '#3a3634', glow: 0.32, env: 0.12, meadow: '#0d1409', room: '#8a7556' },
}

const VERT = `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w; }`
// No tone mapping here: fog has none either, and the ground must fade into the horizon.
const FRAG = `
varying vec3 vDir; uniform vec3 top, horizon, sun, sunDir; uniform float night;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a*noise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float h = max(d.y, 0.0);
  vec3 c = mix(horizon, top, pow(smoothstep(0.0, 0.75, h), 0.7));
  float near = max(dot(d, sunDir), 0.0);
  vec2 q = d.xz / (h + 0.25);
  float cloud = smoothstep(0.50, 0.78, fbm(q * 1.7)) * smoothstep(0.03, 0.22, h);
  c = mix(c, mix(vec3(1.0), sun * 0.09, night), cloud * mix(0.8, 0.35, night));
  c += sun * mix(pow(near, 400.0) * 3.0 + pow(near, 12.0) * 0.12, smoothstep(0.9993, 0.9996, near) * 1.4 + pow(near, 60.0) * 0.10, night);
  if (night > 0.5 && h > 0.02) {
    vec2 g = vec2(atan(d.z, d.x) * 60.0, asin(d.y) * 60.0), cell = floor(g);
    float r = hash(cell); vec2 at = 0.2 + 0.6 * vec2(hash(cell + 3.7), hash(cell + 9.1));
    float star = smoothstep(0.09, 0.0, length(fract(g) - at)) * step(0.90, r);
    c += vec3(0.85, 0.9, 1.0) * star * (r - 0.9) * 10.0 * smoothstep(0.02, 0.25, h) * (1.0 - cloud);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`

function Sky({ look, night }) {
  const uniforms = useMemo(() => ({
    top: { value: new THREE.Color(look.top) }, horizon: { value: new THREE.Color(look.horizon) }, sun: { value: new THREE.Color(look.sun) },
    sunDir: { value: new THREE.Vector3(...look.sunAt).normalize() }, night: { value: night ? 1 : 0 },
  }), [look, night])
  return (
    <mesh name="mirrored" frustumCulled={false} raycast={() => null}>
      <sphereGeometry args={[90, 48, 24]} />
      <shaderMaterial key={night} vertexShader={VERT} fragmentShader={FRAG} uniforms={uniforms} toneMapped={false} side={THREE.BackSide} depthWrite={false} />
    </mesh>
  )
}

// Shapes lying on the land, from plan points; texture in meters.
const CX = W_BOTTOM / 2, CY = H_LEFT / 2
// Draped: road and yard are cut crosswise into strips that follow the ground.
function drape(rows, at, lift) {
  const pos = [], uv = [], index = [], n = rows[0].length
  rows.forEach((row, j) => row.forEach(([x, y], i) => {
    const X = x - CX, Z = y - CY
    pos.push(X, at(X, Z) + lift, Z); uv.push(X, Z)
    if (i && j) { const c = j * n + i, d = c - n; index.push(d - 1, d, c - 1, d, c, c - 1) }
  }))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(index); g.computeVertexNormals()
  if (g.attributes.normal.getY(n + 1) < 0) {               // wound the other way round: turn it face up
    g.index.array.reverse(); g.computeVertexNormals()
  }
  return g
}

// Open meadow with the road, the gravel yard and the one big tree, as on the satellite picture.
function Site({ at }) {
  const { road, yard, twinYard } = useMemo(() => {
    const line = new THREE.CatmullRomCurve3(PLACE.road.map(([x, y]) => new THREE.Vector3(x, y, 0))).getSpacedPoints(150)
    const side = s => line.map((p, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y)
      const w = s * (PLACE.roadW / 2 + 0.18 * Math.sin(i * 1.7 + s) + 0.10 * Math.sin(i * 4.1))
      return [p.x - (b.y - a.y) / l * w, p.y + (b.x - a.x) / l * w]
    })
    const [l, rgt] = [side(1), side(-1)], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    const gravelYard = outline => {
      const soft = new THREE.CatmullRomCurve3(outline.map(([x, y]) => new THREE.Vector3(x, y, 0)), true).getSpacedPoints(60).map(p => [p.x, p.y])
      return drape(range(30).map((_, i) => range(8).map(t => mix(soft[i], soft[60 - i], t))), at, 0.10)
    }
    const range = n => Array.from({ length: n + 1 }, (_, i) => i / n)
    return {
      road: drape(l.map((p, i) => range(4).map(t => mix(p, rgt[i], t))), at, 0.07),
      yard: gravelYard(PLACE.yard), twinYard: gravelYard(PLACE.twinYard),
    }
  }, [at])
  const leaves = useMemo(() => {
    let a = 11
    const rand = () => (a = (a * 16807) % 2147483647) / 2147483647
    return mergeGeometries(Array.from({ length: 26 }, () => {
      const t = rand() * 6.28, r = Math.sqrt(rand()) * 2.7, h = rand()
      return new THREE.IcosahedronGeometry(1.1 + rand() * 0.7, 2).translate(Math.cos(t) * r * (1.1 - h * 0.5), 3.4 + h * 4, Math.sin(t) * r * (1.1 - h * 0.5))
    }))
  }, [])
  const gravel = <TrueColorMaterial map={gravelTexture()} fill={0.25} roughness={1} {...LAMPLESS} />
  const quiet = { raycast: () => null }
  return (
    <>
      <mesh geometry={road} receiveShadow {...quiet}>{gravel}</mesh>
      <mesh geometry={yard} receiveShadow {...quiet}>{gravel}</mesh>
      <mesh geometry={twinYard} receiveShadow {...quiet}>{gravel}</mesh>
      <group position={[PLACE.tree[0] - CX, at(PLACE.tree[0] - CX, PLACE.tree[1] - CY), PLACE.tree[1] - CY]} scale={0.65}>
        <mesh geometry={leaves} {...quiet}><TrueColorMaterial color="#3f5a2c" fill={0.15} roughness={1} {...LAMPLESS} /></mesh>
        <mesh position={[0, 1.8, 0]} {...quiet}><cylinderGeometry args={[0.22, 0.34, 3.6, 12]} /><TrueColorMaterial color="#54412f" fill={0.15} roughness={1} {...LAMPLESS} /></mesh>
      </group>
    </>
  )
}

export default function Surroundings({ night }) {
  const look = night ? LOOK.night : LOOK.day
  const scene = useThree(s => s.scene)
  const terrain = useTerrain()
  useLayoutEffect(() => {
    scene.userData.glow = look.glow
    scene.environmentIntensity = look.env
    for (const [k, c] of [['top', look.top], ['horizon', look.horizon], ['ground', look.meadow], ['room', look.room]]) GLASS_LIGHT[k].value.set(c)
  }, [scene, look])
  return (
    <>
      <Sky look={look} night={night} />
      <fogExp2 attach="fog" args={[look.horizon, 0.00012]} />      {/* haze: a third at 5 km */}
      <hemisphereLight args={[look.sky, look.earth, look.ambient]} />
      <directionalLight position={look.sunAt} color={look.sun} intensity={look.power} castShadow
        shadow-mapSize-width={4096} shadow-mapSize-height={4096} shadow-normalBias={0.02} shadow-radius={2} shadow-autoUpdate={false}
        shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={11} shadow-camera-bottom={-11} />
      {terrain && <><Terrain terrain={terrain} night={night} /><Site at={terrain.at} /></>}
    </>
  )
}
