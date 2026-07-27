import { COFFEE } from './cabinData.js'

const SHADE = '#1f1f1f'   // matches the 3D pendant fixture

// Standalone 2D top-down symbol for a ceiling pendant, centered over the
// coffee table. Drawn as a dashed shade circle (it is overhead) with a
// warm bulb dot at the center and short radial glow ticks.
export default function Pendant({ px, py, scale, data = COFFEE }) {
  const r = 0.16 * scale        // cone-shade radius (matches the 3D shade)
  const ticks = [0, 45, 90, 135, 180, 225, 270, 315]
  return (
    <g transform={`translate(${px(data.cx)},${py(data.cy)})`}>
      <circle cx={0} cy={0} r={r} fill="none" stroke={SHADE}
              strokeWidth={1.2} strokeDasharray="4 3" opacity={0.85} />
      {ticks.map(a => {
        const rad = (a * Math.PI) / 180
        return (
          <line key={a}
                x1={Math.cos(rad) * (r + 2)} y1={Math.sin(rad) * (r + 2)}
                x2={Math.cos(rad) * (r + 7)} y2={Math.sin(rad) * (r + 7)}
                stroke="#e0b046" strokeWidth={1} opacity={0.7} />
        )
      })}
      <circle cx={0} cy={0} r={3.2} fill="#f3d489" stroke={SHADE} strokeWidth={0.8} />
    </g>
  )
}
