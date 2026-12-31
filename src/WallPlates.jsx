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

// Only to show where the switches go: all lamps follow the day / night button.
export function SwitchPlate({ count = 1, ...props }) {
  return (
    <group {...props}>
      <Frame count={count} />
      {offsets(count).map(o => (
        <mesh key={o} position={[o, 0, 0.012]} rotation={[-0.07, 0, 0]}>
          <boxGeometry args={[SIZE - 0.024, SIZE - 0.024, 0.007]} />
          <TrueColorMaterial color="#2c2c2c" roughness={0.45} />
        </mesh>
      ))}
    </group>
  )
}
