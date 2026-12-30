import { TrueColorMaterial } from './materials'

// Black wall plates, facing local +z, centered on their group. Modules are 71mm
// apart, as in standard multi-gang frames.
const PITCH = 0.071, SIZE = 0.081

function Frame({ count, vertical }) {
  const long = SIZE + (count - 1) * PITCH
  return (
    <mesh position={[0, 0, 0.005]} castShadow>
      <boxGeometry args={vertical ? [SIZE, long, 0.01] : [long, SIZE, 0.01]} />
      <TrueColorMaterial color="#1c1c1c" roughness={0.5} />
    </mesh>
  )
}

const offsets = count => Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * PITCH)

export function SocketPlate({ count, vertical = false, ...props }) {
  return (
    <group {...props}>
      <Frame count={count} vertical={vertical} />
      {offsets(count).map(o => (
        <group key={o} position={vertical ? [0, o, 0.0105] : [o, 0, 0.0105]}>
          <mesh><ringGeometry args={[0.0195, 0.022, 40]} /><meshStandardMaterial color="#5a5d60" /></mesh>
          <mesh><circleGeometry args={[0.0195, 40]} /><meshStandardMaterial color="#0d0d0d" roughness={0.7} /></mesh>
          {[-1, 1].map(p => (
            <mesh key={p} position={[p * 0.0095, 0, 0.0005]}><circleGeometry args={[0.0028, 20]} /><meshStandardMaterial color="#8a8d90" /></mesh>
          ))}
        </group>
      ))}
    </group>
  )
}

// `gangs`: [{ on, toggle }] from left to right.
export function SwitchPlate({ gangs, ...props }) {
  // while the pointer is locked (walk mode) the aimed switch is used instead
  const click = toggle => e => { if (e.delta < 5 && !document.pointerLockElement) { e.stopPropagation(); toggle() } }
  return (
    <group {...props}>
      <Frame count={gangs.length} />
      {offsets(gangs.length).map((o, i) => (
        <mesh key={o} position={[o, 0, 0.012]} rotation={[gangs[i].on ? 0.07 : -0.07, 0, 0]} onClick={click(gangs[i].toggle)}>
          <boxGeometry args={[SIZE - 0.024, SIZE - 0.024, 0.007]} />
          <TrueColorMaterial color="#2c2c2c" roughness={0.45} />
        </mesh>
      ))}
    </group>
  )
}

export const gangOffsets = offsets
