import { BATH as B, BATH_FIT as F, BATH_LIGHT, KNEE_WALL_HEIGHT, ROOF_PITCH_DEG } from './cabinData.js'

const LINE = '#6b7a80', FONT = "'Helvetica Neue',Arial,sans-serif"

// Bathroom fittings on the 2D plan (proposal).
export default function BathroomPlan({ px, py, scale }) {
  const { shower: S, wc, vanity: V } = F
  const box = (x1, y1, x2, y2, fill, more) => (
    <rect x={px(x1)} y={py(y1)} width={(x2 - x1) * scale} height={(y2 - y1) * scale} fill={fill} stroke={LINE} strokeWidth={1} {...more} />
  )
  const label = (x, y, t, more) => (
    <text x={px(x)} y={py(y)} textAnchor="middle" fontSize={9} fontWeight={700} fill="#46555b" fontFamily={FONT} {...more}>{t}</text>
  )
  const x180 = B.x2 - (1.80 - KNEE_WALL_HEIGHT) / Math.tan(ROOF_PITCH_DEG * Math.PI / 180)   // standing height ends here
  const r = wc.w / 2 * scale, y0 = B.y1 + wc.box
  return (
    <g>
      <rect x={px(x180)} y={py(B.y1)} width={(B.x2 - x180) * scale} height={(B.y2 - B.y1) * scale} fill="#1e1e1e" opacity={0.06} />
      <line x1={px(x180)} y1={py(B.y1)} x2={px(x180)} y2={py(B.y2)} stroke={LINE} strokeWidth={1} strokeDasharray="5,4" />
      {label(0, 0, 'SLOPE · UNDER 1.80', { x: 0, y: 0, transform: `translate(${px((x180 + B.x2) / 2) + 3},${py((B.y1 + B.y2) / 2)}) rotate(-90)` })}
      {box(S.x1, S.y1, S.x2, S.y2, '#d5dfe1')}
      <line x1={px(S.x1)} y1={py(S.y2)} x2={px(S.x1 + S.glass)} y2={py(S.y2)} stroke="#3a7ca5" strokeWidth={3} />
      <line x1={px(S.x2)} y1={py(S.y1)} x2={px(S.x2)} y2={py(S.y2)} stroke="#3a7ca5" strokeWidth={3} />
      <line x1={px(S.x1 + S.head)} y1={py(S.y1)} x2={px(S.x1 + S.head)} y2={py(S.y1 + 0.28)} stroke={LINE} strokeWidth={2} />
      <circle cx={px(S.x1 + S.head)} cy={py(S.y1 + 0.28)} r={0.11 * scale} fill="#fff" stroke={LINE} strokeWidth={1} />
      {label((S.x1 + S.x2) / 2, S.y1 + 0.60, 'SHOWER')}
      {label((S.x1 + S.x2) / 2, S.y1 + 0.73, `${(S.x2 - S.x1).toFixed(2)} × ${(S.y2 - S.y1).toFixed(2)}`)}
      {box(wc.cx - wc.boxW / 2, B.y1, wc.cx + wc.boxW / 2, y0, '#c9bfae')}
      <path d={`M ${px(wc.cx) - r} ${py(y0)} h ${2 * r} V ${py(y0 + wc.l) - r} a ${r} ${r} 0 0 1 ${-2 * r} 0 Z`} fill="#fff" stroke={LINE} strokeWidth={1} />
      {label(wc.cx, y0 + 0.28, 'WC')}
      {box(V.x1, B.y2 - V.d, V.x2, B.y2, '#c9a26a')}
      <circle cx={px((V.x1 + V.x2) / 2)} cy={py(B.y2 - V.d / 2)} r={0.20 * scale} fill="#fff" stroke={LINE} strokeWidth={1} />
      <circle cx={px(BATH_LIGHT.x)} cy={py(BATH_LIGHT.y)} r={6} fill="#ffe9a8" stroke="#b58a2a" strokeWidth={1.2} />
      {label(5.05, 1.24, 'BATHROOM', { fontSize: 13 })}
      {label(5.05, 1.24 + 0.15, `${((B.x2 - B.x1) * (B.y2 - B.y1)).toFixed(1)} m² at floor level`)}
    </g>
  )
}
