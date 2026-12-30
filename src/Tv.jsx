import { TV, ROUTER } from './cabinData.js'

const WOOD    = '#c79a62'
const WOOD_DK = '#6b4a26'
const SCREEN  = '#1a1f24'

// facing → clockwise rotation of the canonical (faces-south) drawing
const TV_ROT2D = {
  south: 0, west: 90, north: 180, east: 270,
  southwest: 45, southeast: 315, northwest: 135, northeast: 225,
}

// Standalone 2D top-down TV: the corner cabinet's outline with the screen
// panel standing on it, rotated to face `facing`.
export default function Tv({ px, py, scale }) {
  const { cx, cy, panelW, facing, footprint } = TV
  const pW = panelW * scale
  return (
    <g>
      <polygon points={footprint.map(([x, y]) => `${px(x)},${py(y)}`).join(' ')}
               fill={WOOD} stroke={WOOD_DK} strokeWidth={1.2} strokeLinejoin="round" />
      <g transform={`translate(${px(cx)},${py(cy)}) rotate(${TV_ROT2D[facing] ?? 0})`}>
        <rect x={-pW / 2} y={-2.5} width={pW} height={5} fill={SCREEN} stroke={WOOD_DK} strokeWidth={0.8} />
      </g>
      <g transform={`translate(${px(ROUTER.cx)},${py(ROUTER.cy)}) rotate(${TV_ROT2D[ROUTER.facing] ?? 0})`}>
        <rect x={-ROUTER.w * scale / 2} y={-ROUTER.d * scale / 2} width={ROUTER.w * scale} height={ROUTER.d * scale}
              rx={2} fill="#f4f4f2" stroke={WOOD_DK} strokeWidth={0.8} />
        <text y={2.5} textAnchor="middle" fontSize={7} fontWeight={700} fill={SCREEN}
              fontFamily="'Helvetica Neue',Arial,sans-serif">Wi-Fi</text>
      </g>
      <text x={px(0.42)} y={py(footprint[0][1] - 0.55)} textAnchor="middle" fontSize={11} fontWeight={700} fill={WOOD_DK}
            fontFamily="'Helvetica Neue',Arial,sans-serif">TV</text>
    </g>
  )
}
