import { kitchenUnitRects } from './Kitchen.jsx'
import { W_BOTTOM, KITCHEN_UPPER } from './cabinData.js'
import { TrueColorMaterial } from './materials'

// Heights / palette (match the 2D olive scheme)
const COUNTER_H = 0.90
const COUNTER_T = 0.04
const FRIDGE_H  = 2.00
const OLIVE     = '#7c8559'
const OLIVE_DK  = '#4d5436'
const TOP       = '#cfcab8'
const HOB       = '#2b2b2b'
const STEEL     = '#b8bdba'
const METAL     = '#8a8f8c'

const PLINTH = 0.10, GAP = 0.004, FRONT_T = 0.018   // recessed foot, joints between fronts, board thickness

const paint = color => <TrueColorMaterial color={color} fill={0.15} roughness={0.5} />

// Box between two plan corners, from height h1 to h2.
function Part({ x1, x2, y1, y2, h1, h2, children, ...props }) {
  return (
    <mesh position={[(x1 + x2) / 2, (h1 + h2) / 2, (y1 + y2) / 2]} castShadow receiveShadow {...props}>
      <boxGeometry args={[x2 - x1, h2 - h1, y2 - y1]} />
      {children}
    </mesh>
  )
}

// Slim bar handle on a front at x = fx, lying (along y) or upright.
function Handle({ fx, y, h, l, upright = false }) {
  const t = 0.010, out = 0.028
  const bar = upright ? [t, l, t] : [t, t, l], foot = (l / 2 - 0.02)
  return (
    <group position={[fx, h, y]}>
      <mesh position={[-out, 0, 0]}><boxGeometry args={bar} /><meshStandardMaterial color={METAL} metalness={0.6} roughness={0.3} /></mesh>
      {[-foot, foot].map(d => (
        <mesh key={d} position={[-out / 2, upright ? d : 0, upright ? 0 : d]}><boxGeometry args={[out, t, t]} /><meshStandardMaterial color={METAL} metalness={0.6} roughness={0.3} /></mesh>
      ))}
    </group>
  )
}

// Cupboard with separate fronts: `doors` are [y1, y2, h1, h2] within it. Behind the
// joints it is dark, almost up to the front, or their edges would catch the light.
function Cupboard({ r, h1, h2, color, doors, bodyTop = h2 }) {
  const { x1m: fx, x2m: back, y1m: y1, y2m: y2 } = r
  return (
    <group>
      <Part x1={fx + FRONT_T + 0.004} x2={back} y1={y1} y2={y2} h1={h1} h2={bodyTop}>{paint(color)}</Part>
      <Part x1={fx + 0.002} x2={fx + FRONT_T + 0.004} y1={y1 + 0.001} y2={y2 - 0.001} h1={h1} h2={h2} castShadow={false}>
        <meshStandardMaterial color="#15170f" roughness={1} />
      </Part>
      {doors.map(([a, b, lo, hi]) => (
        <Part key={`${a}-${lo}`} x1={fx} x2={fx + FRONT_T} y1={a + GAP / 2} y2={b - GAP / 2} h1={lo + GAP / 2} h2={hi - GAP / 2}>{paint(color)}</Part>
      ))}
    </group>
  )
}

const SINK = { front: 0.10, l: 0.50, w: 0.38, deep: 0.18 }      // bowl: behind the counter's edge, along it, across

function Unit({ r }) {
  const { unit, x1m, x2m, y1m: y1, y2m: y2 } = r
  const cx = (x1m + x2m) / 2, cz = (y1 + y2) / 2
  const wx = x2m - x1m, wz = y2 - y1
  const fx = x1m              // room-facing front (kitchen on the right wall)
  const wallX = x2m           // wall side
  const plinth = (
    <Part x1={fx + 0.05} x2={wallX} y1={y1} y2={y2} h1={0} h2={PLINTH}><meshStandardMaterial color="#1b1c1a" roughness={0.8} /></Part>
  )

  // ── Fridge column ───────────────────────────────────────────────
  if (unit.type === 'fridge') {
    const split = FRIDGE_H * 0.55
    return (
      <group>
        {plinth}
        <Cupboard r={r} h1={PLINTH} h2={FRIDGE_H} color={OLIVE_DK} doors={[[y1, y2, PLINTH, split], [y1, y2, split, FRIDGE_H]]} />
        <Handle fx={fx} y={y1 + 0.05} h={split - 0.30} l={0.45} upright />
        <Handle fx={fx} y={y1 + 0.05} h={split + 0.30} l={0.45} upright />
      </group>
    )
  }

  const top = COUNTER_H - 0.004
  const doors = {
    cabinet: [0.72, 0.42, PLINTH].map((h, i, a) => [y1, y2, h, i ? a[i - 1] : top]),       // three drawers
    sink:    [[y1, cz, PLINTH, top], [cz, y2, PLINTH, top]],
  }[unit.type] ?? [[y1, y2, PLINTH, top]]
  return (
    <group>
      {plinth}
      <Cupboard r={r} h1={PLINTH} h2={COUNTER_H} bodyTop={unit.type === 'sink' ? COUNTER_H - SINK.deep - 0.03 : COUNTER_H} color={OLIVE} doors={doors} />
      {unit.type === 'cabinet' && doors.map(d => <Handle key={d[2]} fx={fx} y={cz} h={d[3] - 0.05} l={0.32} />)}
      {unit.type === 'dishwasher' && <Handle fx={fx} y={cz} h={top - 0.05} l={0.28} />}
      {unit.type === 'counter' && <Handle fx={fx} y={y1 + 0.04} h={top - 0.12} l={0.16} upright />}
      {unit.type === 'sink' && [-1, 1].map(s => <Handle key={s} fx={fx} y={cz + s * 0.04} h={top - 0.12} l={0.16} upright />)}

      {/* ── Built-in electric oven under the hob ── */}
      {unit.type === 'hob' && (() => {
        const ox = fx - 0.012
        return (
          <group>
            {/* oven door panel */}
            <mesh position={[ox, 0.42, cz]} castShadow>
              <boxGeometry args={[0.02, 0.62, wz * 0.92]} />
              <meshStandardMaterial color="#3a3b3d" roughness={0.4} metalness={0.5} />
            </mesh>
            {/* glass window */}
            <mesh position={[ox - 0.006, 0.40, cz]}>
              <boxGeometry args={[0.012, 0.30, wz * 0.62]} />
              <meshStandardMaterial color="#15171a" roughness={0.2} metalness={0.3} />
            </mesh>
            <Handle fx={ox - 0.01} y={cz} h={0.69} l={wz * 0.72} />
            {/* control panel + knobs just below the countertop */}
            <mesh position={[ox, 0.82, cz]}>
              <boxGeometry args={[0.02, 0.10, wz * 0.92]} />
              <meshStandardMaterial color="#2b2c2e" roughness={0.4} metalness={0.4} />
            </mesh>
            {[-1, 0, 1].map(k => (
              <mesh key={k} position={[ox - 0.02, 0.82, cz + k * wz * 0.22]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.016, 0.016, 0.03, 20]} />
                <meshStandardMaterial color={METAL} metalness={0.6} roughness={0.3} />
              </mesh>
            ))}
          </group>
        )
      })()}

      {/* ── Hob: dark glass top + burner rings ── */}
      {unit.type === 'hob' && (
        <>
          <mesh position={[cx, COUNTER_H + COUNTER_T + 0.003, cz]}>
            <boxGeometry args={[wx * 0.78, 0.006, wz * 0.9]} />
            <TrueColorMaterial color={HOB} roughness={0.2} />
          </mesh>
          {[-1, 1].map(a => [-1, 1].map(b => (
            <mesh key={`${a}${b}`} position={[cx + a * wx * 0.18, COUNTER_H + COUNTER_T + 0.0065, cz + b * wz * 0.22]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[wz * 0.13 - 0.003, wz * 0.13, 48]} />
              <meshStandardMaterial color="#8a8a8a" roughness={0.4} />
            </mesh>
          )))}
        </>
      )}

      {/* ── Sink: steel bowl under the cut-out of the counter, and the tap ── */}
      {unit.type === 'sink' && (() => {
        const t = 0.008, bx1 = fx + SINK.front, bx2 = bx1 + SINK.w, by1 = cz - SINK.l / 2, by2 = cz + SINK.l / 2
        const hi = COUNTER_H, lo = hi - SINK.deep
        const steel = <meshStandardMaterial color={STEEL} metalness={0.5} roughness={0.3} />
        return (
          <>
            <Part x1={bx1 - t} x2={bx2 + t} y1={by1 - t} y2={by2 + t} h1={lo - t} h2={lo}>{steel}</Part>
            <Part x1={bx1 - t} x2={bx1} y1={by1 - t} y2={by2 + t} h1={lo} h2={hi}>{steel}</Part>
            <Part x1={bx2} x2={bx2 + t} y1={by1 - t} y2={by2 + t} h1={lo} h2={hi}>{steel}</Part>
            <Part x1={bx1} x2={bx2} y1={by1 - t} y2={by1} h1={lo} h2={hi}>{steel}</Part>
            <Part x1={bx1} x2={bx2} y1={by2} y2={by2 + t} h1={lo} h2={hi}>{steel}</Part>
            <mesh position={[(bx1 + bx2) / 2, lo + 0.001, cz]} rotation={[-Math.PI / 2, 0, 0]}><circleGeometry args={[0.04, 32]} /><meshStandardMaterial color="#3c3f3e" metalness={0.5} roughness={0.4} /></mesh>
            {/* faucet: upright + spout, near the wall */}
            <mesh position={[wallX - 0.07, COUNTER_H + 0.16, cz]} castShadow>
              <cylinderGeometry args={[0.014, 0.014, 0.28, 20]} />
              <meshStandardMaterial color={METAL} metalness={0.7} roughness={0.2} />
            </mesh>
            <mesh position={[wallX - 0.16, COUNTER_H + 0.29, cz]} rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.012, 0.012, 0.20, 20]} />
              <meshStandardMaterial color={METAL} metalness={0.7} roughness={0.2} />
            </mesh>
          </>
        )
      })()}
    </group>
  )
}

// One counter over all the base units, with the cut-out for the sink.
function Counter({ units }) {
  const base = units.filter(r => r.unit.type !== 'fridge'), sink = base.find(r => r.unit.type === 'sink')
  const x1 = base[0].x1m - 0.015, x2 = base[0].x2m
  const y1 = Math.min(...base.map(r => r.y1m)) - 0.01, y2 = Math.max(...base.map(r => r.y2m))
  const cz = (sink.y1m + sink.y2m) / 2, s1 = cz - SINK.l / 2, s2 = cz + SINK.l / 2
  const a = sink.x1m + SINK.front, b = a + SINK.w
  return [[x1, x2, y1, s1], [x1, x2, s2, y2], [x1, a, s1, s2], [b, x2, s1, s2]].map(([p, q, u, v], i) => (
    <Part key={i} x1={p} x2={q} y1={u} y2={v} h1={COUNTER_H} h2={COUNTER_H + COUNTER_T}><TrueColorMaterial color={TOP} roughness={0.45} /></Part>
  ))
}

// Upper (wall) cabinet on the right wall, north of the window.
function UpperCabinet() {
  const u = KITCHEN_UPPER, mid = (u.y1 + u.y2) / 2, h2 = u.bottom + u.height
  const r = { x1m: W_BOTTOM - u.depth, x2m: W_BOTTOM, y1m: u.y1, y2m: u.y2 }
  return (
    <group>
      <Cupboard r={r} h1={u.bottom} h2={h2} color={OLIVE} doors={[[u.y1, mid, u.bottom, h2], [mid, u.y2, u.bottom, h2]]} />
      {[-1, 1].map(s => <Handle key={s} fx={r.x1m} y={mid + s * 0.04} h={u.bottom + 0.12} l={0.16} upright />)}
    </group>
  )
}

// Standalone — render inside the centered model group of Cabin3D,
// which already maps plan (x, y) → world (x, y) and centers the model.
export default function Kitchen3D() {
  const units = kitchenUnitRects()
  return (
    <group>
      {units.map(r => <Unit key={r.unit.id} r={r} />)}
      <Counter units={units} />
      <UpperCabinet />
    </group>
  )
}
