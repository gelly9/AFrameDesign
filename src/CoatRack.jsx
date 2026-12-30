import { RoundedBox } from '@react-three/drei'
import { COAT_RACK as R } from './cabinData.js'
import { TrueColorMaterial } from './materials'

const OAK = '#c9a26a', BLACK = '#1a1a1a'
const W = R.x2 - R.x1, CX = (R.x1 + R.x2) / 2
const hookX = i => R.x1 + (i + 0.5) * W / R.hooks

function Coat({ x, w, l, color }) {
  const top = R.h - 0.06
  return (
    <group position={[x, top, R.y + 0.12]}>
      <RoundedBox args={[w, l, 0.13]} radius={0.055} smoothness={3} position={[0, -l / 2, 0]} castShadow receiveShadow>
        <TrueColorMaterial color={color} />
      </RoundedBox>
      {[-1, 1].map(s => (
        <RoundedBox key={s} args={[0.10, l * 0.72, 0.11]} radius={0.045} smoothness={3}
                    position={[s * (w / 2 + 0.015), -l * 0.40, 0.01]} rotation={[0, 0, s * 0.06]} castShadow receiveShadow>
          <TrueColorMaterial color={color} />
        </RoundedBox>
      ))}
    </group>
  )
}

// Hook rail with two coats, on the step wall (plan coords).
export default function CoatRack() {
  return (
    <group>
      <mesh position={[CX, R.h, R.y + 0.0125]} castShadow receiveShadow>
        <boxGeometry args={[W, 0.12, 0.025]} />
        <TrueColorMaterial color={OAK} />
      </mesh>
      {Array.from({ length: R.hooks }, (_, i) => (
        <group key={i} position={[hookX(i), R.h, R.y + 0.025]}>
          <mesh position={[0, 0, 0.035]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.008, 0.008, 0.07, 12]} />
            <TrueColorMaterial color={BLACK} />
          </mesh>
          <mesh position={[0, 0, 0.075]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.018, 0.018, 0.012, 16]} />
            <TrueColorMaterial color={BLACK} />
          </mesh>
        </group>
      ))}
      <Coat x={hookX(1)} w={0.25} l={0.88} color="#39434d" />
      <Coat x={hookX(4)} w={0.24} l={0.78} color="#6f7459" />
    </group>
  )
}
