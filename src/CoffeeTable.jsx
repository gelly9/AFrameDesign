import { COFFEE } from './cabinData.js'

const WOOD    = '#7a6652'   // matches the TV media console
const WOOD_DK = '#5f5040'

// facing → clockwise rotation of the canonical (long axis horizontal) drawing
const ROT2D = {
  south: 0, west: 90, north: 180, east: 270,
  southwest: 45, southeast: 315, northwest: 135, northeast: 225,
}

// Standalone 2D top-down coffee table: a rounded rectangular top with a
// thin inset panel, rotated to sit square on the 45° sightline.
export default function CoffeeTable({ px, py, scale, data = COFFEE }) {
  const { cx, cy, w, d, facing } = data
  const W = w * scale, D = d * scale
  const x0 = -W / 2, y0 = -D / 2
  const inset = 0.06 * scale
  return (
    <g transform={`translate(${px(cx)},${py(cy)}) rotate(${ROT2D[facing] ?? 0})`}>
      <rect x={x0} y={y0} width={W} height={D} rx={8}
            fill={WOOD} stroke={WOOD_DK} strokeWidth={1.4} />
      <rect x={x0 + inset} y={y0 + inset} width={W - 2 * inset} height={D - 2 * inset}
            rx={5} fill="none" stroke={WOOD_DK} strokeWidth={1} opacity={0.6} />
    </g>
  )
}
