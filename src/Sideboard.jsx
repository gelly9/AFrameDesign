import { SIDEBOARD } from './cabinData.js'

// Standalone 2D top-down sideboard; the front (drawers) faces +x.
export default function Sideboard({ px, py, scale }) {
  const { x1, y1, d, l, h, shelfD, shelfFront, cols } = SIDEBOARD
  const X = px(x1), Y = py(y1), D = d * scale, L = l * scale
  const C = L / cols
  const label = { textAnchor: 'middle', fontSize: 9.5, fontWeight: 700, fill: '#6b4a26',
                  fontFamily: "'Helvetica Neue',Arial,sans-serif" }
  return (
    <g>
      <rect x={X} y={Y} width={D} height={L} rx={2} fill="#c79a62" stroke="#6b4a26" strokeWidth={1.2} />
      {/* drawer fronts */}
      {Array.from({ length: cols }, (_, i) => (
        <rect key={i} x={X + D - 4} y={Y + i * C + 2} width={4} height={C - 4} fill="#6b4a26" />
      ))}
      {/* mug shelf above the counter */}
      <rect x={px(shelfFront - shelfD)} y={Y} width={shelfD * scale} height={L} fill="none" stroke="#6b4a26" strokeWidth={0.8} strokeDasharray="3 3" />
      <text transform={`translate(${X + D * 0.3},${Y + L * 0.42}) rotate(-90)`} {...label}>COFFEE</text>
      <text transform={`translate(${X + D * 0.3 + 13},${Y + L * 0.42}) rotate(-90)`} {...label} fontWeight={500}>
        {l.toFixed(2)} × {d.toFixed(2)}, h {h.toFixed(2)}
      </text>
    </g>
  )
}
