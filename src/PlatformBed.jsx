import { useMemo, useState } from 'react'
import * as THREE from 'three'
import { Spot } from './Lamp'
import { RoundedBox } from '@react-three/drei'
import Bedding from './Bedding'
import { TrueColorMaterial } from './materials'
import { useShadowsOf } from './redraw'
import { parquetTexture } from './floorTiles.js'
import { UPSTAIRS as U, UP_BED as B } from './cabinData.js'

const TAN = Math.tan(U.pitchDeg * Math.PI / 180)
const CX = (U.x1 + U.x2) / 2
const WOOD = B.wood.color, WOOD_DK = '#b58e60'

// Bedding drawer beside the mattress. Click to pull it out or push it back.
// `front` is the platform's front plane, `len` the drawer's length.
function Drawer({ s, front, len }) {
  const [open, setOpen] = useState(false)
  useShadowsOf(open)
  const { x1, x2, h } = B.drawer
  const w = x2 - x1, t = 0.018, body = h - 0.04
  const toggle = e => { if (e.delta < 5) { e.stopPropagation(); setOpen(o => !o) } }
  const panel = (size, at, color = '#c39a6b') => (
    <mesh position={at} castShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.75} />
    </mesh>
  )
  return (
    <group position={[s * (x1 + x2) / 2, 0.012, front + (open ? len - 0.04 : 0)]} onClick={toggle}>
      {panel([w - 0.006, h, t], [0, h / 2, -t / 2], WOOD)}
      {panel([0.28, 0.014, 0.016], [0, h - 0.045, 0.008], '#1b1b1b')}
      {panel([w - 0.05, 0.012, len - t], [0, 0.02, -(len + t) / 2])}
      {panel([w - 0.05, body, t], [0, 0.014 + body / 2, -len + t / 2])}
      {[-1, 1].map(k => <group key={k}>{panel([t, body, len - t], [k * (w - 0.05 - t) / 2, 0.014 + body / 2, -(len + t) / 2])}</group>)}
      {/* folded bedding */}
      {[['#e6ddcf', -1], ['#8f9a86', 1]].map(([c, k]) => (
        <RoundedBox key={c} args={[w * 0.42, 0.14, len - 0.12]} radius={0.04} position={[k * w * 0.225, 0.1, -len / 2 - 0.01]}>
          <meshStandardMaterial color={c} roughness={0.98} />
        </RoundedBox>
      ))}
    </group>
  )
}

// Matte black gooseneck reading lamp: round base with a push button, flexible
// neck, slim cylinder spot. Clicking turns it to the book or to the sloped wall (soft
// ambient light). Local x runs away from
// the bed, z from the glazing into the room. `end` is where the neck meets the head.
const LAMP_AIMS = [
  { end: [-0.17, 0.43, 0.05], at: [-0.42, 0.05, 0.40], power: 3 },
  { end: [0.10, 0.44, 0.05],  at: [0.55, 0.62, 0.15],  power: 1.6 },
]
const HEAD_L = 0.10, BASE_H = 0.028
function ReadingLamp({ s, on }) {
  const [step, setStep] = useState(0)
  useShadowsOf(step)
  const { end, at, power } = LAMP_AIMS[step]
  const target = useMemo(() => new THREE.Object3D(), [])
  const { neck, headQ } = useMemo(() => {
    const e = new THREE.Vector3(...end), d = new THREE.Vector3(...at).sub(e).normalize()
    // leaves the base straight up and runs into the head along its axis
    const curve = new THREE.CubicBezierCurve3(
      new THREE.Vector3(0, BASE_H, 0), new THREE.Vector3(0.02, 0.42, 0), e.clone().addScaledVector(d, -0.22), e)
    return {
      neck: new THREE.TubeGeometry(curve, 64, 0.0075, 14),
      headQ: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d),
    }
  }, [end, at])
  const toggle = e => { if (e.delta < 5) { e.stopPropagation(); setStep(n => (n + 1) % LAMP_AIMS.length) } }
  const black = <TrueColorMaterial color="#1a1a1a" roughness={0.6} side={THREE.DoubleSide} />
  return (
    <group position={[s * B.lamp.x, B.h, B.lamp.y]} scale={[s, 1, 1]} onClick={toggle}>
      <mesh position={[0, BASE_H / 2, 0]} castShadow><cylinderGeometry args={[0.045, 0.045, BASE_H, 48]} />{black}</mesh>
      <mesh position={[0, BASE_H + 0.003, 0.027]}>
        <cylinderGeometry args={[0.007, 0.007, 0.006, 24]} />
        <meshStandardMaterial color="#b9bcc0" roughness={0.3} metalness={0.6} />
      </mesh>
      <mesh geometry={neck} castShadow>{black}</mesh>
      <group position={end} quaternion={headQ}>
        <mesh position={[0, -HEAD_L / 2, 0]} castShadow><cylinderGeometry args={[0.016, 0.016, HEAD_L, 32]} />{black}</mesh>
        <mesh position={[0, -HEAD_L - 0.001, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.013, 32]} />
          <meshStandardMaterial color="#fff4dc" emissive="#ffd9a0" emissiveIntensity={on ? 1.6 : 0} toneMapped={!on} side={THREE.DoubleSide} />
        </mesh>
      </group>
      <primitive object={target} position={at} />
      <Spot on={on} name="reading" position={end} target={target} intensity={power} angle={0.5} penumbra={0.8} distance={3} color="#ffd9a6" />
    </group>
  )
}

// Wall-to-wall timber platform against the glazing, with a bedding drawer on
// either side of its front and a mattress let into the top. `y` is the room face of the glazing,
// `dir` points from there into the room (±1), `depth` is the platform's
// and `drawerLen` the drawers'.
export default function PlatformBed({ y, dir, depth, drawerLen, lampsOn }) {
  const SLAB = 0.05, under = B.h - SLAB
  const half = h => U.width / 2 - h / TAN - 0.005          // half width under the slope
  const slab = useMemo(() => {
    const s = new THREE.Shape([[-half(under), under], [half(under), under], [half(B.h), B.h], [-half(B.h), B.h]]
      .map(p => new THREE.Vector2(...p)))
    return new THREE.ExtrudeGeometry(s, { depth: depth - B.gap, bevelEnabled: false })
  }, [depth])
  const mid = B.w / 2 + 0.12                               // half width of the closed middle part
  const filler = useMemo(() => {                            // drawer → slope
    const s = new THREE.Shape([[B.drawer.x2, 0], [half(0), 0], [half(under), under], [B.drawer.x2, under]]
      .map(p => new THREE.Vector2(...p)))
    return new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: false })
  }, [])
  const front = depth - 0.03
  // z here runs from the glazing into the room
  return (
    <group position={[CX, 0, y]} rotation={[0, dir > 0 ? 0 : Math.PI, 0]}>
      <mesh geometry={slab} position={[0, 0, B.gap]} castShadow receiveShadow>
        <TrueColorMaterial map={parquetTexture(B.wood)} roughness={0.7} />
      </mesh>
      {/* closed middle; on each side a drawer, its dark bay, and the filler to the slope */}
      <mesh position={[0, under / 2, (B.gap + front) / 2]}>
        <boxGeometry args={[2 * mid, under, front - B.gap]} />
        <TrueColorMaterial color={WOOD_DK} roughness={0.8} />
      </mesh>
      {[-1, 1].map(s => (
        <group key={s}>
          <mesh position={[s * (mid + half(under)) / 2, under / 2, front - drawerLen - 0.03]}>
            <boxGeometry args={[half(under) - mid, under, 0.02]} />
            <meshStandardMaterial color="#33241a" roughness={0.9} />
          </mesh>
          <mesh geometry={filler} position={[0, 0, front - 0.018]} scale={[s, 1, 1]}>
            <TrueColorMaterial color={WOOD_DK} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
          <Drawer s={s} front={front} len={drawerLen} />
        </group>
      ))}
      {[-1, 1].map(s => <ReadingLamp on={lampsOn} key={s} s={s} />)}
      {/* dark reveal around the well the mattress sits in */}
      <mesh position={[0, B.h + 0.001, B.gap + B.l / 2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[B.w + 0.03, B.l + 0.03]} />
        <meshStandardMaterial color="#1f1610" roughness={1} />
      </mesh>
      <RoundedBox args={[B.w, B.t, B.l]} radius={0.03} position={[0, B.top - B.t / 2, B.gap + B.l / 2]} castShadow receiveShadow>
        <TrueColorMaterial color="#f6f3ed" roughness={0.95} />
      </RoundedBox>
      <Bedding />
    </group>
  )
}
