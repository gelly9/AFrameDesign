import { COUCH as C } from './cabinData.js'

const LINE = '#8a7d66'

// L-shaped couch on the 2D plan.
export default function Couch({ px, py, scale }) {
  const { x1, x2, y1, y2, d, backT, armW, longSeats, shortSeats, fabric, fabricDk } = C
  const xi = x2 - d, yi = y1 + d
  const box = (ax, ay, bx, by, fill, key) => (
    <rect key={key} x={px(ax)} y={py(ay)} width={(bx - ax) * scale} height={(by - ay) * scale}
          rx={3} fill={fill} stroke={LINE} strokeWidth={1} />
  )
  const longW = (xi - x1 - armW) / longSeats, shortW = (y2 - armW - yi) / shortSeats
  return (
    <g>
      {box(x1, y1, x2, y1 + backT, fabricDk)}
      {box(x2 - backT, y1, x2, y2, fabricDk)}
      {box(x1, y1 + backT, x1 + armW, yi, fabricDk)}
      {box(xi, y2 - armW, x2 - backT, y2, fabricDk)}
      {Array.from({ length: longSeats }, (_, i) =>
        box(x1 + armW + i * longW, y1 + backT, x1 + armW + (i + 1) * longW, yi, fabric, `l${i}`))}
      {box(xi, y1 + backT, x2 - backT, yi, fabric)}
      {Array.from({ length: shortSeats }, (_, i) =>
        box(xi, yi + i * shortW, x2 - backT, yi + (i + 1) * shortW, fabric, `s${i}`))}
    </g>
  )
}
