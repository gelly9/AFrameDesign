import { Canvas, useThree, useFrame, invalidate } from '@react-three/fiber'
import { OrbitControls, PointerLockControls, Environment } from '@react-three/drei'
import { createContext, useContext, useMemo, useState, useEffect, useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import {
  W_TOP, H_LEFT, W_BOTTOM, STEP_Y, 
  WALL_HEIGHT, WALL_THICK,
  ROOM_POLYGON, WALL_SEGMENTS,
  ENTRANCE, TERRACE_DOOR, BATHROOM_DOOR, RIGHT_WINDOW, TOP_WINDOW,
  STUD_SIZE, STUD_HEIGHT, JOIST_BOTTOM, JOIST_REVEAL, STUDS, FLOOR_AREA,
  STAIR, STAIR_X1, STAIR_X2, STAIR_Y1, STAIR_Y2,
  BEAMS, JOIST, JOIST_YS, hangAt,
} from './cabinData.js'
import Kitchen3D from './Kitchen3D'
import { kitchenUnitRects } from './Kitchen.jsx'
import DiningTable3D from './DiningTable3D'   // kept for later; bar is used instead
import Bar3D from './Bar3D'
import Couch3D from './Couch3D'
import CoffeeTable3D from './CoffeeTable3D'
import { floorTexture, oakTexture } from './floorTiles'
import { TrueColorMaterial, WhitePaint, TONES } from './materials'
import StairRailing from './StairRailing'
import Merged from './Merged'
import { FpsCounter, FpsLabel } from './Fps'
import { GroundSkirting } from './Skirting'
import { Timber, grain } from './Wood'
import { GLASS, tintedGlass, mirrorReady } from './Glass'
import { shadowsChanged, onShadowsChanged, useShadowsOf } from './redraw'
import sunsetUrl from './assets/sunset.hdr?url'
import CoatRack from './CoatRack'
import Bathroom from './Bathroom'
import Exterior, { Twin } from './Exterior'
import Surroundings from './Surroundings'
import { useTerrain } from './Terrain'
import Lamp, { Spot, PHONE } from './Lamp'
import { SocketPlate, SwitchPlate } from './WallPlates'
import { UpstairsModel, CeilingLight, WallSwitch } from './Upstairs'
import Sideboard3D from './Sideboard3D'
import Tv3D from './Tv3D'
import { DINING, BAR, COUCH_RECTS, COAT_RACK, TV, COFFEE, FLOOR_SOCKET, FLOOR_OPTIONS, SIDEBOARD, UPSTAIRS, STAIR_SWITCH, TRIPLE, TRIPLE_PLATES, COUNTER_SOCKET, STAIR_SOCKET, BACK_SOCKET, TV_SOCKET, STAIR_RAIL, SLAT_OPTIONS, TREAD, CLADDING_OPTIONS, NOOK_SWITCH, NOOK_LIGHT, BATH_SWITCH, BATH, BATH_DOOR_Y, BATH_FIT, BATH_WINDOW, BATH_LIGHT, UP_FLOOR, UP_BED, upHeadroom, KITCHEN_SPOTS, KNEE_WALL_HEIGHT, ROOF_PITCH_DEG, HOUSE, SITE } from './cabinData.js'

// ── Coordinate convention ─────────────────────────────────────────
// Plan coords are (x, y) with y increasing downward (south).
// World coords map: worldX = planX, worldZ = planY, worldY = up.
// (A straight identity on z keeps the same handedness as the 2D plan,
//  so the model reads the same way round as the floor plan.)
const toWorld = ([x, y]) => [x, y]

// ── Openings, defined by ABSOLUTE plan-coordinate endpoints ───────
// These are computed the exact same way the 2D floor plan computes them,
// so the two views can never drift apart.
const OPENINGS = [
  // Entrance — bottom wall: A-frame glass facade, 4 panels + transom row
  {
    wall: 'bottom', kind: 'door',
    p: [ENTRANCE.fromLeft, H_LEFT],
    q: [ENTRANCE.fromLeft + ENTRANCE.width, H_LEFT],
    sill: 0, h: ENTRANCE.height,
    recess: ENTRANCE.recess, glass: ENTRANCE.glass, cols: ENTRANCE.cols, post: ENTRANCE.post, doorCols: ENTRANCE.doorCols, transom: ENTRANCE.transom,
  },
  // Terrace door — right wall, just below the inner step wall (STEP_Y + fromTop)
  {
    wall: 'right', kind: 'door',
    p: [W_BOTTOM, STEP_Y + TERRACE_DOOR.fromTop],
    q: [W_BOTTOM, STEP_Y + TERRACE_DOOR.fromTop + TERRACE_DOOR.width],
    sill: 0, h: TERRACE_DOOR.height, recess: TERRACE_DOOR.recess, glass: true, doorCols: [0], handle: 1, swing: 1,   // hinged on the stair side, opens onto the terrace
  },
  // Right window — right wall, measured from bottom
  {
    wall: 'right', kind: 'window',
    p: [W_BOTTOM, H_LEFT - RIGHT_WINDOW.fromBottom - RIGHT_WINDOW.width],
    q: [W_BOTTOM, H_LEFT - RIGHT_WINDOW.fromBottom],
    sill: RIGHT_WINDOW.sillHeight, h: RIGHT_WINDOW.height, recess: RIGHT_WINDOW.recess, cols: 2,
  },
  // Top window — top wall, measured from right end (x = W_TOP)
  {
    wall: 'top', kind: 'window',
    p: [W_TOP - TOP_WINDOW.fromRight - TOP_WINDOW.width, 0],
    q: [W_TOP - TOP_WINDOW.fromRight, 0],
    sill: TOP_WINDOW.sillHeight, h: TOP_WINDOW.height, recess: TOP_WINDOW.recess,
  },
  // Bathroom door — inner vertical wall (x = W_TOP), from bottom of that wall
  {
    wall: 'innerVert', kind: 'door',
    p: [W_TOP, BATH_DOOR_Y[0]],
    q: [W_TOP, BATH_DOOR_Y[1]],
    sill: 0, h: BATHROOM_DOOR.height, hole: true,      // the door itself is in Bathroom.jsx
  },
]

// Inside the living area, the bathroom or its doorway (plan coords)?
const inBath = (x, y) => x > W_TOP && y < BATH.y2
function insideRoom(x, y) {
  if (inBath(x, y)) {
    if (x < BATH.x1) return y > BATH_DOOR_Y[0] && y < BATH_DOOR_Y[1]
    return x < BATH.x2 && y > BATH.y1
  }
  let inside = false
  for (let i = 0, j = ROOM_POLYGON.length - 1; i < ROOM_POLYGON.length; j = i++) {
    const [xi, yi] = ROOM_POLYGON[i]
    const [xj, yj] = ROOM_POLYGON[j]
    const hit = (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi
    if (hit) inside = !inside
  }
  return inside
}

// Clearance kept around the figure when placing it (≈ its standing
// footprint radius; 0.50m shoulder width fits the 0.525m cabinet↔stud gap).
const PERSON_R = 0.25

// Inside the room AND at least BODY_R clear of every wall (so the
// walk-through camera can't clip through walls).
const BODY_R = 0.30
function insideRoomClear(x, y) {
  // the nearer points catch walls thinner than BODY_R with a room behind them
  return insideRoom(x, y) && [BODY_R, BODY_R / 2].every(r =>
    insideRoom(x + r, y) && insideRoom(x - r, y) &&
    insideRoom(x, y + r) && insideRoom(x, y - r))
}

// Footprints (plan rects [x1, y1, x2, y2]) the figure may not overlap.
function blockedRects() {
  const rects = kitchenUnitRects().map(r => [r.x1m, r.y1m, r.x2m, r.y2m])
  rects.push([STAIR_X1, STAIR_Y1, STAIR_X2, STAIR_Y2])
  for (const s of STUDS)
    rects.push([s.cx - STUD_SIZE / 2, s.cy - STUD_SIZE / 2, s.cx + STUD_SIZE / 2, s.cy + STUD_SIZE / 2])
  rects.push([BAR.cx - BAR.w / 2, BAR.cy - BAR.d / 2,
              BAR.cx + BAR.w / 2, BAR.cy + BAR.d / 2])
  // Orientation-aware footprints. Diagonal facings use a conservative
  // square bounding box; axis-aligned swap extents for east/west.
  const foot = (cx, cy, along, depth, facing) => {
    if (facing && facing.length > 5) {            // 'southwest', 'northeast', …
      const h = (along + depth) * Math.SQRT1_2 / 2
      return [cx - h, cy - h, cx + h, cy + h]
    }
    const ew = facing === 'east' || facing === 'west'
    const xH = ew ? depth / 2 : along / 2
    const yH = ew ? along / 2 : depth / 2
    return [cx - xH, cy - yH, cx + xH, cy + yH]
  }
  rects.push(...COUCH_RECTS)
  const { shower: S, wc, vanity: V } = BATH_FIT
  rects.push([S.x2 - 0.01, S.y1, S.x2, S.y2], [S.x1, S.y2 - 0.01, S.x1 + S.glass, S.y2])   // shower glass
  rects.push([wc.cx - wc.boxW / 2, 0, wc.cx + wc.boxW / 2, wc.box], [wc.cx - wc.w / 2, 0, wc.cx + wc.w / 2, wc.box + wc.l])
  rects.push([V.x1, BATH.y2 - V.d, V.x2, BATH.y2])
  rects.push([COAT_RACK.x1, COAT_RACK.y, COAT_RACK.x2, COAT_RACK.y + COAT_RACK.d])
  rects.push(foot(COFFEE.cx, COFFEE.cy, COFFEE.w, COFFEE.d, COFFEE.facing))
  rects.push([SIDEBOARD.x1, SIDEBOARD.y1, SIDEBOARD.x1 + SIDEBOARD.d, SIDEBOARD.y1 + SIDEBOARD.l])
  const tvX = TV.footprint.map(p => p[0]), tvY = TV.footprint.map(p => p[1])
  rects.push([Math.min(...tvX), Math.min(...tvY), Math.max(...tvX), Math.max(...tvY)])
  return rects
}

// True if a circle of radius PERSON_R at (x, y) overlaps any item footprint.
function hitsItem(x, y) {
  for (const [x1, y1, x2, y2] of blockedRects()) {
    const nx = Math.max(x1, Math.min(x, x2))   // nearest point on rect
    const ny = Math.max(y1, Math.min(y, y2))
    const dx = x - nx, dy = y - ny
    if (dx * dx + dy * dy < PERSON_R * PERSON_R) return true
  }
  return false
}

// ── Extruded L-shape floor ────────────────────────────────────────
const FloorTile = createContext(FLOOR_OPTIONS[0])
// Plain tile color, for the bits of floor carried through door openings.
function FloorPatchMaterial() {
  return <TrueColorMaterial color={useContext(FloorTile).color} />
}

function Floor({ onPick, tile }) {
  const geom = useMemo(() => {
    const s = new THREE.Shape()
    ROOM_POLYGON.forEach(([x, y], i) => {
      if (i === 0) s.moveTo(x, y)
      else         s.lineTo(x, y)
    })
    s.closePath()
    return new THREE.ExtrudeGeometry(s, { depth: 0.10, bevelEnabled: false })
  }, [])
  // +PI/2 about X maps shape (x, y_plan) → world (x, 0, +y_plan).
  return (
    <mesh geometry={geom} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow
          onClick={(e) => { e.stopPropagation(); onPick && onPick(e.point) }}>
      <TrueColorMaterial map={floorTexture(tile)} side={THREE.DoubleSide} />
    </mesh>
  )
}

const THICK = WALL_THICK   // 0.20m, built outward from the interior line

// Shared structural timber color — studs, tie beams and all joists.
// Change this one value to recolor the whole timber frame.

// Open or shut, for walking through; set by the door itself.
const terraceDoor = { open: false }

// The part of the terrace door that moves, hinged at local (x, z). Click to open or close.
function SwingLeaf({ x, z, swing, children }) {
  const [open, setOpen] = useState(terraceDoor.open)
  const ref = useRef(), wide = swing * Math.PI / 2
  const toggle = e => {
    if (e.delta >= 5) return
    e.stopPropagation()
    // it does not shut on someone standing in the doorway, who would be stuck there
    const at = ref.current.parent.worldToLocal(e.camera.position.clone())     // in the wall's own axes
    if (open && at.x > x - 0.1 && at.x < x + TERRACE_DOOR.width && Math.abs(at.z) < 0.6) return
    setOpen(!open)
  }
  useEffect(() => { terraceDoor.open = open; shadowsChanged(0, 300, 1200) }, [open])
  useFrame((_, frame) => {
    const g = ref.current, to = open ? wide : 0
    if (g.rotation.y === to) return
    if (Math.abs(to - g.rotation.y) < 0.001) { g.rotation.y = to; return }
    invalidate()
    g.rotation.y += (to - g.rotation.y) * (1 - Math.exp(-Math.min(frame, 0.05) * 7))
  })
  return (
    <group ref={ref} position={[x, 0, z]} onClick={toggle}>
      <group position={[-x, 0, -z]}>{children}</group>
    </group>
  )
}

// ── A single door/window, optionally glass with mullions + transom ──
function Opening({ op, w, cx, cy, depth = THICK + 0.05, panelDepth = depth }) {
  const h = op.h
  const isGlass = op.glass || op.kind === 'window'
  const cols = op.cols || (op.panes ? op.panes[0] : 1)
  const rows = op.panes ? op.panes[1] : 1
  const barT  = 0.06               // mullion thickness
  const frameColor = '#17191b'

  const bars = [], leaf = op.swing ? [] : bars          // leaf: what swings
  const top = cy + h / 2

  // outer frame ring
  bars.push(
    <mesh key="ft" position={[cx, top - barT / 2, 0]}><boxGeometry args={[w, barT, depth + 0.01]} /><meshStandardMaterial color={frameColor} roughness={0.6} /></mesh>,
    <mesh key="fb" position={[cx, cy - h / 2 + barT / 2, 0]}><boxGeometry args={[w, barT, depth + 0.01]} /><meshStandardMaterial color={frameColor} roughness={0.6} /></mesh>,
    <mesh key="fl" position={[cx - w / 2 + barT / 2, cy, 0]}><boxGeometry args={[barT, h, depth + 0.01]} /><meshStandardMaterial color={frameColor} roughness={0.6} /></mesh>,
    <mesh key="fr" position={[cx + w / 2 - barT / 2, cy, 0]}><boxGeometry args={[barT, h, depth + 0.01]} /><meshStandardMaterial color={frameColor} roughness={0.6} /></mesh>,
  )

  // vertical mullions between columns
  for (let j = 1; j < cols; j++) {
    const lx = cx - w / 2 + (j * w) / cols
    const t = op.post && j === cols / 2 ? op.post : barT
    bars.push(
      <mesh key={`v${j}`} position={[lx, cy, 0]}>
        <boxGeometry args={[t, h, depth + 0.01]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} />
      </mesh>
    )
  }

  // transom: a single horizontal bar near the top
  if (op.transom) {
    const ly = top - op.transom * h
    bars.push(
      <mesh key="transom" position={[cx, ly, 0]}>
        <boxGeometry args={[w, barT, depth + 0.01]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} />
      </mesh>
    )
  }

  // door leaves among the columns: a sash inside the frame, with a lever
  // handle on both faces at the edge where the two leaves meet
  const doorCols = op.doorCols || []
  const sash = 0.07, colW = w / cols
  const meetX = cx - w / 2 + colW * (doorCols[0] + doorCols.length / 2)
  const leafTop = op.transom ? top - op.transom * h - barT / 2 : top - barT
  const leafBot = cy - h / 2 + barT
  doorCols.forEach(j => {
    // the leaf next to the wide post is that much narrower
    const cut = op.post && j === cols / 2 ? (op.post - barT) / 2 : 0
    const lx = cx - w / 2 + (j + 0.5) * colW + cut / 2
    const innerW = colW - barT - cut, midY = (leafTop + leafBot) / 2
    const side = op.handle || Math.sign(meetX - lx)
    const parts = [
      [[lx, leafTop - sash / 2, 0], [innerW, sash, 0.07]],
      [[lx, leafBot + sash / 2, 0], [innerW, sash, 0.07]],
      [[lx - innerW / 2 + sash / 2, midY, 0], [sash, leafTop - leafBot, 0.07]],
      [[lx + innerW / 2 - sash / 2, midY, 0], [sash, leafTop - leafBot, 0.07]],
    ]
    parts.forEach(([position, args], i) => leaf.push(
      <mesh key={`d${j}-${i}`} position={position}><boxGeometry args={args} /><meshStandardMaterial color="#202326" roughness={0.6} /></mesh>
    ))
    if (side > 0) for (const z of [-1, 1]) leaf.push(        // one lever, on the leaf that opens first
      <mesh key={`d${j}h${z}`} position={[lx + side * (innerW / 2 - sash / 2 - 0.04), cy - h / 2 + 1.05, z * 0.06]}>
        <boxGeometry args={[0.13, 0.025, 0.03]} />
        <meshStandardMaterial color="#0c0d0e" roughness={0.5} />
      </mesh>
    )
  })

  // even horizontal mullions (when panes specify rows)
  for (let k = 1; k < rows; k++) {
    const ly = cy - h / 2 + (k * h) / rows
    bars.push(
      <mesh key={`h${k}`} position={[cx, ly, 0]}>
        <boxGeometry args={[w, barT, depth + 0.01]} />
        <meshStandardMaterial color={frameColor} roughness={0.6} />
      </mesh>
    )
  }

  const pane = (
      <mesh position={[cx, cy, 0]}>
        <boxGeometry args={op.swing ? [w - 2 * barT, h - 2 * barT, 0.02] : [w, h, panelDepth]} />
        {isGlass ? <primitive object={op.tint ? tintedGlass(op.tint) : GLASS} attach="material" /> : <meshStandardMaterial color="#4a3925" roughness={0.7} />}
      </mesh>
  )
  return (
    <group>
      {op.swing ? <SwingLeaf x={cx - w / 2 + barT} z={-0.035 * op.swing} swing={op.swing}>{pane}{leaf}</SwingLeaf> : pane}
      {bars}
    </group>
  )
}

function rectPath(x1, x2, y1, y2) {
  const p = new THREE.Path()
  p.moveTo(x1, y1); p.lineTo(x2, y1); p.lineTo(x2, y2); p.lineTo(x1, y2); p.closePath()
  return p
}

// ── One vertical wall, with openings projected onto it ────────────
function Wall({ from, to, height, openings, out = [0, 0], thick = THICK, ext = [0, 0], opacity = 0.4 }) {
  const A = from, B = to
  const dx = B[0] - A[0]
  const dy = B[1] - A[1]
  const L  = Math.hypot(dx, dy)

  // local X axis of the box must align with the plan direction A→B.
  // After a Y-rotation by θ, local +X → world (cosθ, 0, -sinθ).
  // Wall world direction is (dx, 0, dy)/L  ⇒  θ = atan2(-dy, dx).
  const angle = Math.atan2(-dy, dx)

  // Offset the wall OUTWARD by half its thickness so its inner face
  // sits exactly on the interior dimension line. `ext` lengthens (or
  // shortens) each end so the corners close cleanly.
  const midX = (A[0] + B[0]) / 2 + out[0] * (thick / 2)
  const midY = (A[1] + B[1]) / 2 + out[1] * (thick / 2)
  const [mwx, mwz] = toWorld([midX, midY])

  // Unit vector along the wall in plan space, for projecting openings.
  const ux = dx / L, uy = dy / L
  // Is local +z the outward side? (local +Z → plan (sinθ, cosθ))
  const outZ = Math.sign(Math.sin(angle) * out[0] + Math.cos(angle) * out[1]) || 1

  const placed = openings.map(op => {
    const cx = (op.p[0] + op.q[0]) / 2
    const cy = (op.p[1] + op.q[1]) / 2
    // distance of opening center from A along the wall
    const d = (cx - A[0]) * ux + (cy - A[1]) * uy
    return {
      op, w: Math.hypot(op.q[0] - op.p[0], op.q[1] - op.p[1]),
      x: d - L / 2, y: op.sill + op.h / 2 - height / 2,
    }
  })
  // Solid wall with real cut-outs for the recessed openings.
  const geo = useMemo(() => {
    const xa = -L / 2 - ext[0], xb = L / 2 + ext[1], hy = height / 2
    const s = new THREE.Shape()
    s.moveTo(xa, -hy)
    const cut = placed.filter(p => p.op.recess || p.op.hole)
    // floor-length openings notch the outline (left to right), others are holes
    for (const { op, w, x } of cut.filter(p => p.op.sill === 0).sort((a, b) => a.x - b.x)) {
      s.lineTo(x - w / 2, -hy); s.lineTo(x - w / 2, -hy + op.h)
      s.lineTo(x + w / 2, -hy + op.h); s.lineTo(x + w / 2, -hy)
    }
    s.lineTo(xb, -hy); s.lineTo(xb, hy); s.lineTo(xa, hy); s.closePath()
    for (const { op, w, x, y } of cut)
      if (op.sill > 0) s.holes.push(rectPath(x - w / 2, x + w / 2, y - op.h / 2, y + op.h / 2))
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false })
    g.translate(0, 0, -thick / 2)
    return g
  }, [L, height, thick])

  return (
    <group position={[mwx, height / 2, mwz]} rotation={[0, angle, 0]}>
      <mesh geometry={geo} castShadow receiveShadow>
        <WhitePaint side={THREE.DoubleSide}
                              transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
      </mesh>
      {placed.filter(p => !p.op.hole).map(({ op, w, x, y }, i) => op.recess ? (
        // frame fills the wall from the recess out to the outer face
        <group key={i} position={[0, 0, outZ * op.recess / 2]}>
          <Opening op={op} w={w} cx={x} cy={y} depth={thick - op.recess - 0.01}
                   panelDepth={op.kind === 'door' ? 0.05 : 0.03} />
          {/* floor carried through the wall thickness */}
          {op.sill === 0 && (
            <mesh position={[x, -height / 2 - 0.05, -outZ * op.recess / 2]} receiveShadow>
              <boxGeometry args={[w, 0.10, thick]} />
              <FloorPatchMaterial />
            </mesh>
          )}
        </group>
      ) : <Opening key={i} op={op} w={w} cx={x} cy={y} />)}
    </group>
  )
}

// ── A-frame roof: its slope (the roof itself is in Exterior.jsx) ────────
const ROOF_PITCH    = ROOF_PITCH_DEG * Math.PI / 180
const ROOF_OVERHANG = HOUSE.eave   // eave begins this far outside the wall line

// Roof height above a given plan x (Infinity where there is no roof).
function roofHeightAt(x) {
  const footX = -ROOF_OVERHANG
  if (x < footX || x > W_TOP) return Infinity
  return (x - footX) * Math.tan(ROOF_PITCH)
}

// Vertical drywall along the left edge of the floor (its face is the x = 0
// dimension line), standing on the floor at the foot of the roof slope.
function KneeWall({ opacity }) {
  const thick = 0.025
  const h = KNEE_WALL_HEIGHT
  return (
    <mesh position={[-thick / 2, h / 2, H_LEFT / 2]} receiveShadow>
      <boxGeometry args={[thick, h, H_LEFT]} />
      <WhitePaint
                            transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
    </mesh>
  )
}

// Height of the sloped drywall's room face above plan x: it starts on top of
// the vertical strip and rises at the roof pitch.
function liningHeightAt(x) {
  return KNEE_WALL_HEIGHT + x * Math.tan(ROOF_PITCH)
}
// Headroom under the slopes: the left one, and the right one in the bathroom.
const headroomAt = (x, y) => liningHeightAt(inBath(x, y) ? Math.min(x, W_BOTTOM - x) : x)

// Sloped drywall from the top of the vertical strip up to the tie beam B1.
function SlopeLining({ opacity }) {
  const x2 = BEAMS.find(b => b.id === 'B1').x - STUD_SIZE / 2   // beam's outer face
  const h1 = liningHeightAt(0), h2 = liningHeightAt(x2)
  const thick = 0.025
  const len = Math.hypot(x2, h2 - h1)
  // shift half a thickness outward so the ROOM face lies on the line
  const ox = -Math.sin(ROOF_PITCH) * thick / 2, oy = Math.cos(ROOF_PITCH) * thick / 2
  return (
    <mesh position={[x2 / 2 + ox, (h1 + h2) / 2 + oy, H_LEFT / 2]} rotation={[0, 0, ROOF_PITCH]} receiveShadow>
      <boxGeometry args={[len, thick, H_LEFT]} />
      <WhitePaint
                            transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
    </mesh>
  )
}

// A wall running along x at plan-y = wy, with its TOP clipped to the
// roof slope so it never pokes above the roof. Built as an extruded
// profile (floor → min(wall height, roof height)).
// `op` (a recessed opening) is cut out of the wall for real.
function ClippedXWall({ x1, x2, wy, outward, opacity = 0.4, op }) {
  const xa = Math.min(x1, x2) - WALL_THICK / 2
  const xb = Math.max(x1, x2) + WALL_THICK / 2
  const SINK = 0.25                                  // ends inside the roof, below the tiles
  const topAt = x => Math.min(WALL_HEIGHT, roofHeightAt(x) - SINK)
  const xCross = -ROOF_OVERHANG + (WALL_HEIGHT + SINK) / Math.tan(ROOF_PITCH)  // roof == wall height
  const geo = useMemo(() => {
    const s = new THREE.Shape()
    s.moveTo(xa, 0)
    if (op.sill === 0) {                    // floor-length: notch the outline
      s.lineTo(op.p[0], 0); s.lineTo(op.p[0], op.h)
      s.lineTo(op.q[0], op.h); s.lineTo(op.q[0], 0)
    }
    s.lineTo(xb, 0)
    s.lineTo(xb, topAt(xb))
    if (xCross > xa && xCross < xb) s.lineTo(xCross, WALL_HEIGHT)
    s.lineTo(xa, topAt(xa))
    s.closePath()
    if (op.sill > 0) s.holes.push(rectPath(op.p[0], op.q[0], op.sill, op.sill + op.h))
    return new THREE.ExtrudeGeometry(s, { depth: WALL_THICK, bevelEnabled: false })
  }, [xa, xb, xCross, op])
  const z = outward < 0 ? wy - WALL_THICK : wy   // sit outside the interior line
  return (
    <mesh geometry={geo} position={[0, 0, z]} castShadow receiveShadow>
      <WhitePaint side={THREE.DoubleSide}
                            transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
    </mesh>
  )
}

const ENTRANCE_OP   = OPENINGS.find(o => o.wall === 'bottom')
const TOP_WINDOW_OP = OPENINGS.find(o => o.wall === 'top')
const BATH_WINDOW_OP = {                               // its wall is in Bathroom.jsx
  kind: 'window',
  p: [BATH_WINDOW.cx - BATH_WINDOW.width / 2, 0], q: [BATH_WINDOW.cx + BATH_WINDOW.width / 2, 0],
  sill: BATH_WINDOW.sillHeight, h: BATH_WINDOW.height, recess: BATH_WINDOW.recess, tint: BATH_WINDOW.tint,
}

// Recessed opening on an x-running wall: the frame fills the wall from
// `recess` out to the outer face, leaving a reveal on the room side.
function RecessedOpening({ op, outward }) {
  const w = op.q[0] - op.p[0]
  const cx = (op.p[0] + op.q[0]) / 2
  const wy = op.p[1]
  const frame = WALL_THICK - op.recess
  return (
    <group>
      <group position={[cx, op.sill + op.h / 2, wy + outward * (op.recess + frame / 2)]}>
        <Opening op={op} w={w} cx={0} cy={0} depth={frame - 0.01} panelDepth={0.03} />
      </group>
      {/* floor carried through the wall thickness */}
      {op.sill === 0 && (
        <mesh position={[cx, -0.05, wy + outward * WALL_THICK / 2]} receiveShadow>
          <boxGeometry args={[w, 0.10, WALL_THICK]} />
          <FloorPatchMaterial />
        </mesh>
      )}
    </group>
  )
}

// ── Staircase: steel mono-stringer with floating oak treads ───────
// Open underneath (usable space below). Starts low at the right (door)
// and rises toward the left.
function Staircase() {
  const nSteps  = Math.round(STAIR.run / STAIR.treadDepth)
  const rise    = UP_FLOOR / nSteps
  const zMid    = (STAIR_Y1 + STAIR_Y2) / 2
  const TREAD_T = TREAD.thick
  const STEEL = SLAT_OPTIONS.find(o => o.name === 'Black').color   // same black as the slats
  // each tread a different cut of the board, grain along the step on every face
  const treads = useMemo(() => Array.from({ length: nSteps }, (_, i) => (
    grain(new THREE.BoxGeometry(STAIR.treadDepth + TREAD.overhang, TREAD_T, STAIR.width), 2, i)
  )), [])

  // Central inclined steel spine: bottom-right (floor) → top-left (upper floor)
  const x1 = STAIR_X2, x2 = STAIR_X1
  const len = Math.hypot(x2 - x1, UP_FLOOR)
  const ang = Math.atan2(UP_FLOOR, x2 - x1)

  const parts = []
  for (let i = 0; i < nSteps; i++) {
    const h = (nSteps - i) * rise                       // tread top height
    const xC = STAIR_X1 + (i + 0.5) * STAIR.treadDepth
    // oak tread
    parts.push(
      <mesh key={`t${i}`} position={[xC, h - TREAD_T / 2, zMid]} castShadow receiveShadow>
        <primitive object={treads[i]} attach="geometry" />
        <TrueColorMaterial map={oakTexture(TREAD.color)} fill={0.2} roughness={0.6} />
      </mesh>
    )
    // steel bracket joining spine to tread
    parts.push(
      <mesh key={`b${i}`} position={[xC, h - TREAD_T - 0.1, zMid]} castShadow>
        <boxGeometry args={[0.14, 0.20, 0.16]} />
        <TrueColorMaterial color={STEEL} roughness={0.7} />
      </mesh>
    )
  }

  return (
    <group>
      {/* steel spine */}
      <mesh position={[(x1 + x2) / 2, UP_FLOOR / 2 - 0.13, zMid]} rotation={[0, 0, ang]} castShadow>
        <boxGeometry args={[len, 0.20, 0.16]} />
        <TrueColorMaterial color={STEEL} roughness={0.7} />
      </mesh>
      {parts}
    </group>
  )
}

// ── 1.80m human figure for scale ──────────────────────────────────
function Person({ at }) {
  const [wx, wz] = toWorld(at)
  useShadowsOf(at)
  const skin = '#caa07a'
  const cloth = '#3f5d73'
  return (
    <group position={[wx, 0, wz]}>
      {/* legs */}
      <mesh position={[-0.10, 0.45, 0]} castShadow>
        <capsuleGeometry args={[0.08, 0.74, 4, 8]} />
        <meshStandardMaterial color={cloth} roughness={0.8} />
      </mesh>
      <mesh position={[0.10, 0.45, 0]} castShadow>
        <capsuleGeometry args={[0.08, 0.74, 4, 8]} />
        <meshStandardMaterial color={cloth} roughness={0.8} />
      </mesh>
      {/* torso */}
      <mesh position={[0, 1.18, 0]} castShadow>
        <capsuleGeometry args={[0.16, 0.42, 4, 8]} />
        <meshStandardMaterial color={cloth} roughness={0.8} />
      </mesh>
      {/* arms */}
      <mesh position={[-0.22, 1.18, 0]} rotation={[0, 0, 0.12]} castShadow>
        <capsuleGeometry args={[0.05, 0.52, 4, 8]} />
        <meshStandardMaterial color={cloth} roughness={0.8} />
      </mesh>
      <mesh position={[0.22, 1.18, 0]} rotation={[0, 0, -0.12]} castShadow>
        <capsuleGeometry args={[0.05, 0.52, 4, 8]} />
        <meshStandardMaterial color={cloth} roughness={0.8} />
      </mesh>
      {/* head */}
      <mesh position={[0, 1.66, 0]} castShadow>
        <sphereGeometry args={[0.13, 16, 16]} />
        <meshStandardMaterial color={skin} roughness={0.7} />
      </mesh>
    </group>
  )
}

// Plain square timber post, floor to the underside of the tie beam.
function Stud({ x, z, cut }) {
  return <Timber position={[x, STUD_HEIGHT / 2, z]} size={[STUD_SIZE, STUD_HEIGHT, STUD_SIZE]} cut={cut} />
}

function Studs() {
  return STUDS.map((s, i) => {
    const [wx, wz] = toWorld([s.cx, s.cy])
    return <Stud key={s.id} x={wx} z={wz} cut={i} />
  })
}

// 20×20cm tie beams sitting on top of the studs, running front-to-back.
function TieBeams() {
  return BEAMS.map((b, i) => (
    <Timber key={b.id} position={[b.x, STUD_HEIGHT + b.height / 2, (b.y1 + b.y2) / 2]} size={[b.width, b.height, b.y2 - b.y1]} cut={i + 4} />
  ))
}

// Joists in front of the stairs, front to back (the stairwell is left open).
const joistYs = () => JOIST_YS.filter(y => y - JOIST.width / 2 >= STAIR_Y2).reverse()

// Cross joists resting on top of beams B1 & B2, spanning x between them.
function CrossJoists() {
  const b1 = BEAMS.find(b => b.id === 'B1')
  const b2 = BEAMS.find(b => b.id === 'B2')
  const xMid = (b1.x + b2.x) / 2
  const len  = Math.abs(b2.x - b1.x) + JOIST.width          // span across, onto the beams
  const cY   = JOIST_BOTTOM + JOIST.height / 2
  return (
    <group>
      {joistYs().map((y, i) => (
        <Timber key={i} position={[xMid, cY, y]} size={[len, JOIST.height, JOIST.width]} cut={i + 7} />
      ))}
    </group>
  )
}

// Drywall ceiling between the joists, recessed so the bottom 7cm of
// each joist stays exposed.
function DrywallCeiling() {
  const b1 = BEAMS.find(b => b.id === 'B1')
  const b2 = BEAMS.find(b => b.id === 'B2')
  const x1 = b1.x - JOIST.width / 2, x2 = b2.x + JOIST.width / 2   // out to the joist ends
  const xMid = (x1 + x2) / 2, len = x2 - x1
  const joistBottom = JOIST_BOTTOM
  const thick = 0.025
  const cy = joistBottom + JOIST_REVEAL + thick / 2
  const ys = joistYs()
  const panels = []
  for (let i = 0; i < ys.length - 1; i++) {
    const a = ys[i] - JOIST.width / 2
    const b = ys[i + 1] + JOIST.width / 2
    panels.push(
      <mesh key={i} position={[xMid, cy, (a + b) / 2]} receiveShadow>
        <boxGeometry args={[len, thick, a - b]} />
        <WhitePaint />
      </mesh>
    )
  }
  // end panel: from the glazing to the first joist
  const firstEdge = ys[0] + JOIST.width / 2
  panels.push(
    <mesh key="front" position={[xMid, cy, (H_LEFT + firstEdge) / 2]} receiveShadow>
      <boxGeometry args={[len, thick, H_LEFT - firstEdge]} />
      <WhitePaint />
    </mesh>
  )
  // closes the front wall up to the recessed ceiling
  panels.push(
    <mesh key="frontwall" position={[xMid, WALL_HEIGHT + 0.01, H_LEFT + 0.005]}>
      <boxGeometry args={[len, 0.06, 0.016]} />
      <WhitePaint />
    </mesh>
  )
  // end panel: from the last joist out to the start of the stairwell
  const lastEdge = ys[ys.length - 1] - JOIST.width / 2
  const wellY2 = UPSTAIRS.hall.y2                       // the stairwell is as wide as the hall
  if (lastEdge > wellY2) {
    panels.push(
      <mesh key="stairend" position={[xMid, cy, (lastEdge + wellY2) / 2]} receiveShadow>
        <boxGeometry args={[len, thick, lastEdge - wellY2]} />
        <WhitePaint />
      </mesh>
    )
  }
  return <group>{panels}</group>
}

// Joists beside the bathroom, front to back.
const bathroomJoistYs = () => JOIST_YS.filter(y => y + JOIST.width / 2 <= STEP_Y).reverse()

// Joists over the bathroom (upper area): span from beam B1 to the
// bathroom wall (inner vertical wall at x = W_TOP), one edge on the wall.

// Hall floor beside the stairwell: the trimmer the stairs hang on, and the joists
// that end on it.
function HallJoists() {
  const b1 = BEAMS.find(b => b.id === 'B1'), T = 0.10
  const x1 = b1.x - JOIST.width / 2, x2 = STAIR_X1 - T - 0.002, cY = JOIST_BOTTOM + JOIST.height / 2
  const south = joistYs().at(-1) - JOIST.width / 2
  return (
    <group>
      <Timber position={[x2 + T / 2, cY, (STEP_Y + south) / 2]} size={[T, JOIST.height, south - STEP_Y]} cut={31} />
      {JOIST_YS.filter(y => y > STEP_Y && y < STAIR_Y2).map((y, i) => (
        <Timber key={y} position={[(x1 + x2) / 2, cY, y]} size={[x2 - x1, JOIST.height, JOIST.width]} cut={i + 32} />
      ))}
    </group>
  )
}
function BathroomJoists() {
  const b1 = BEAMS.find(b => b.id === 'B1')
  const xMid = (b1.x + W_TOP) / 2
  const len  = (W_TOP - b1.x) + JOIST.width           // onto B1 + sit on the wall
  const cY = JOIST_BOTTOM + JOIST.height / 2
  return (
    <group>
      {bathroomJoistYs().map((y, i) => (
        <Timber key={i} position={[xMid, cY, y]} size={[len, JOIST.height, JOIST.width]} cut={i + 20} />
      ))}
    </group>
  )
}

// Drywall between the bathroom joists (recessed 7cm like the main ceiling).
function BathroomDrywall() {
  const b1 = BEAMS.find(b => b.id === 'B1')
  const x1 = b1.x - JOIST.width / 2, x2 = W_TOP       // joist west end → bathroom wall
  const xMid = (x1 + x2) / 2, len = x2 - x1
  const joistBottom = JOIST_BOTTOM
  const thick = 0.025
  const cy = joistBottom + JOIST_REVEAL + thick / 2
  const ys = bathroomJoistYs()
  const panels = ys.slice(0, -1).map((y, i) => {
    const a = y - JOIST.width / 2
    const b = ys[i + 1] + JOIST.width / 2
    return { c: (a + b) / 2, w: a - b }
  })
  // end panel: from the last joist out to the back (top) wall
  const last = ys[ys.length - 1] - JOIST.width / 2
  panels.push({ c: last / 2, w: last })
  return (
    <group>
      {panels.map((p, i) => (
        <mesh key={i} position={[xMid, cy, p.c]} receiveShadow>
          <boxGeometry args={[len, thick, p.w]} />
          <WhitePaint />
        </mesh>
      ))}
      {/* closes the walls up to the recessed ceiling */}
      <mesh position={[(x1 + W_TOP) / 2, WALL_HEIGHT + 0.01, -0.005]}><boxGeometry args={[W_TOP - x1, 0.06, 0.016]} /><WhitePaint /></mesh>
      <mesh position={[W_TOP + 0.005, WALL_HEIGHT + 0.01, STEP_Y / 2]}><boxGeometry args={[0.016, 0.06, STEP_Y]} /><WhitePaint /></mesh>
    </group>
  )
}

// Flat drywall closing the gaps the joisted ceilings don't reach (between
// the bathroom & main ceilings, and out to the right wall over the kitchen)
// — leaves only the actual stair opening bare.
function StairLinkDrywall() {
  const b1 = BEAMS.find(b => b.id === 'B1')
  const b2 = BEAMS.find(b => b.id === 'B2')
  const xW = b1.x - JOIST.width / 2                    // joist west end (1.20)
  const xE = b2.x + JOIST.width / 2                    // joist east end
  const thick = 0.025
  const joistBottom = JOIST_BOTTOM
  const cyRecess = joistBottom + JOIST_REVEAL + thick / 2      // flush with the recessed drywall
  const cyFlush  = joistBottom + thick / 2             // flush with the joist undersides
  const bathSouth = bathroomJoistYs()[0] - JOIST.width / 2   // south edge of bathroom ceiling
  const panel = (x1, x2, y1, y2, cy, key) => (
    <mesh key={key} position={[(x1 + x2) / 2, cy, (y1 + y2) / 2]} receiveShadow>
      <boxGeometry args={[x2 - x1, thick, y2 - y1]} />
      <WhitePaint />
    </mesh>
  )
  return (
    <group>
      {panel(xW, STAIR_X1, STAIR_Y1, UPSTAIRS.hall.y2, cyRecess, 'west')}        {/* alongside the stairwell */}
      {panel(xW, W_TOP, bathSouth, STEP_Y, cyRecess, 'step')}             {/* bathroom → inner step */}
      {panel(xE, W_BOTTOM, STEP_Y, H_LEFT, cyFlush, 'east')}           {/* B2 → right wall, over the door and kitchen */}
    </group>
  )
}

// The light of two neighboring downlights together (one source is cheaper to draw than
// two), and a single fixture: dark housing ring and glowing lens set into the soffit.
function KitchenBeam({ x, z, h, on }) {
  const target = useMemo(() => {
    const o = new THREE.Object3D()
    o.position.set(x, 0, z)
    return o
  }, [x, z])
  return (
    <>
      {on && <primitive object={target} />}
      <Spot on={on} name="kitchen" position={[x, h, z]} target={target}
        angle={0.78} penumbra={1} intensity={22} distance={6} color="#ffeccf" />
    </>
  )
}

function CeilingSpot({ x, z, h, on }) {
  return (
    <group>
      <mesh position={[x, h + 0.01, z]}>
        <cylinderGeometry args={[0.065, 0.065, 0.03, 20]} />
        <meshStandardMaterial color="#1c1c1c" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[x, h - 0.008, z]}>
        <cylinderGeometry args={[0.05, 0.05, 0.006, 20]} />
        <meshStandardMaterial color="#fff3e0" emissive="#ffdca0"
          emissiveIntensity={on ? 3 : 0} toneMapped={false} />
      </mesh>
    </group>
  )
}

// Four downlights recessed into the kitchen soffit, evenly along the run.
function KitchenSpots({ on }) {
  // flush with the soffit (gipszkarton) underside, not hanging below it
  const joistBottom = JOIST_BOTTOM
  const h = joistBottom + 0.008
  const x = W_BOTTOM - KITCHEN_SPOTS.fromRightWall
  const ys = KITCHEN_SPOTS.fromFront.map(d => H_LEFT - d)
  return (
    <group>
      {ys.map((z, i) => <CeilingSpot key={i} x={x} z={z} h={h} on={on} />)}
      {[0, 2].map(i => <KitchenBeam key={i} x={x} z={(ys[i] + ys[i + 1]) / 2} h={h} on={on} />)}
    </group>
  )
}

// Matte-black cone pendant: canopy up in the drywall bay between two cross joists,
// or under the joist right above it (hangAt), warm bulb at the opening. Used for both the dining bar and the
// coffee table. Light follows the `on` flag; coneBottom sets the drop.
function JoistPendant({ on, name, cx, cy, coneBottom = 1.60 }) {
  const { y, top: soffit } = hangAt(cy)                   // where the canopy sits
  const coneH = 0.23, coneR = 0.17
  const coneY = coneBottom + coneH / 2
  const coneTop = coneBottom + coneH
  const cordTop = soffit, cordBottom = coneTop
  const cordMid = (cordTop + cordBottom) / 2, cordLen = cordTop - cordBottom
  const BLACK = '#1f1f1f'
  return (
    <group>
      <mesh position={[cx, soffit - 0.008, y]}>
        <cylinderGeometry args={[0.055, 0.055, 0.02, 24]} />
        <meshStandardMaterial color={BLACK} roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh position={[cx, cordMid, y]}>
        <cylinderGeometry args={[0.006, 0.006, cordLen, 8]} />
        <meshStandardMaterial color={BLACK} roughness={0.5} />
      </mesh>
      {/* cone shade (open at the wide bottom); no shadow, so that some light reaches the ceiling */}
      <mesh position={[cx, coneY, y]}>
        <coneGeometry args={[coneR, coneH, 32, 1, true]} />
        <meshStandardMaterial color={BLACK} roughness={0.45} metalness={0.55} side={THREE.DoubleSide} />
      </mesh>
      {/* warm bulb at the opening */}
      <mesh position={[cx, coneBottom + 0.05, y]}>
        <sphereGeometry args={[0.05, 20, 20]} />
        <meshStandardMaterial color="#fff4dc"
          emissive={on ? '#ffd98a' : '#3a3a3a'} emissiveIntensity={on ? 2 : 0} toneMapped={false} />
      </mesh>
      <Lamp on={on} name={name} position={[cx, coneBottom, y]} intensity={7.5} distance={7} color="#ffebcb" />
    </group>
  )
}

// ── Orbit (dollhouse) camera: damping + zoom/pan guardrails ──────────
function OrbitCam({ cx, cy, night }) {
  const camera = useThree(s => s.camera), gl = useThree(s => s.gl)
  const ref = useRef(), lamps = useLamps(night), side = useRef('front'), terrain = useTerrain()
  useFrame(() => {
    if (Math.abs(camera.position.z) > 1) side.current = camera.position.z > 0 ? 'front' : 'rear'
    lightOnly(gl, lamps.current, o => LAMPS[side.current].includes(o.name))
  })
  useEffect(() => {
    invalidate()
    camera.position.set(8, 4, 16.5)      // default framing: the house from the front
    ref.current?.target.set(0, 1.8, 0)
    camera.updateProjectionMatrix()
    const { near } = camera
    return () => { camera.near = near; camera.updateProjectionMatrix() }
  }, [camera])
  const clamp = () => {
    const c = ref.current
    if (!c) return
    // keep the orbit target within the house footprint so it can't drift off
    c.target.x = Math.max(-cx, Math.min(cx, c.target.x))
    c.target.z = Math.max(-cy, Math.min(cy, c.target.z))
    c.target.y = Math.max(0, Math.min(UP_FLOOR + 1, c.target.y))
    // the land rises behind the house: stay above it
    const low = terrain ? terrain.at(camera.position.x, camera.position.z) + 1.5 : 0
    if (camera.position.y < low) { camera.position.y = low; camera.lookAt(c.target) }
    // from far away thin layers (road on grass) would flicker with a near plane this close
    const near = Math.max(0.1, c.getDistance() * 0.02)
    if (Math.abs(near - camera.near) > near * 0.05) { camera.near = near; camera.updateProjectionMatrix() }
  }
  return (
    <OrbitControls ref={ref} makeDefault onChange={clamp}
      enableDamping dampingFactor={0.08}
      minDistance={2.5} maxDistance={160} zoomSpeed={1.5}
      maxPolarAngle={Math.PI / 2 - 0.05} />
  )
}

// True if (x,y) is on the staircase footprint.
function onStair(x, y) {
  return x >= STAIR_X1 && x <= STAIR_X2 && y >= STAIR_Y1 && y <= STAIR_Y2
}

// Floor height under the walk camera, which is currently at height `from`: on
// the stairs it follows the ramp (low at the right/terrace end → upper floor at
// the left); elsewhere it stays on the level it is on.
const isUp = from => from > UP_FLOOR / 2
function groundHeight(x, y, from) {
  if (x > W_BOTTOM + WALL_THICK && !isUp(from)) return SITE.slabTop
  if (!onStair(x, y)) return isUp(from) ? UP_FLOOR : 0
  return (STAIR_X2 - x) / STAIR.run * UP_FLOOR
}

// Where one walks on the stairs, between the wall and the railing. The same for both
// floors' rules, which take over from each other halfway up: whatever one allows, the
// other must too, or the walker is stuck there.
const LANE = [STAIR_Y1 + BODY_R + 0.01, STAIR_RAIL.y - 0.16]
// Beside the lane at either end of the railing: which way (y) leads into it, else 0.
function towardLane(x, y) {
  if (x < STAIR_X1 - 0.35 || x > STAIR_RAIL.startX + 0.45 || y < STAIR_Y1 || y > UPSTAIRS.hall.y2) return 0
  return y < LANE[0] ? 1 : y > LANE[1] ? -1 : 0
}

// Walk collision upstairs: the hall and stairwell, the two rooms, and the two
// doorways joining them.
function walkClearUp(x, y) {
  const { back, hall, front, doorFrom, x1 } = UPSTAIRS
  const inHall = y >= hall.y1 + 0.075 && y <= hall.y2 - 0.075
  if (onStair(x, y)) return y >= LANE[0] && y <= LANE[1]
  if (x > STAIR_X1 && inHall) return false
  if (upHeadroom(x) < 1.75) return false
  const inDoor = r => x >= x1 + doorFrom + 0.15 && x <= x1 + doorFrom + r.doorW - 0.15
  return inHall
    || (y >= back.y1 + UP_BED.depth.back + 0.2 && y <= back.y2 - 0.18)
    || (y >= front.y1 + 0.18 && y <= front.y2 - UP_BED.depth.front - 0.2)
    || (inDoor(back)  && y > back.y2 - 0.2  && y < hall.y1 + 0.1)
    || (inDoor(front) && y > hall.y2 - 0.1  && y < front.y1 + 0.2)
}

// Outside one can walk on the terrace, and through its door while that is open.
const DOOR_Y = [STEP_Y + TERRACE_DOOR.fromTop, STEP_Y + TERRACE_DOOR.fromTop + TERRACE_DOOR.width]
const inTerraceDoor = (x, y) => terraceDoor.open && y > DOOR_Y[0] + 0.18 && y < DOOR_Y[1] - 0.15
  && x > W_BOTTOM - BODY_R - 0.05 && x < W_BOTTOM + WALL_THICK + BODY_R + 0.05
function onTerrace(x, y) {
  const wall = W_BOTTOM + WALL_THICK, end = SITE.terraceX2
  if (x < wall + 0.25 || x > end - 0.1 || y < BATH.y2 + 0.2 || y > H_LEFT + WALL_THICK + 0.05) return false
  if (terraceDoor.open && x < wall + TERRACE_DOOR.width + 0.1 && y < DOOR_Y[0] + 0.18) return false   // the open leaf
  return ![STEP_Y + 0.15, H_LEFT + WALL_THICK - 0.15].some(p => Math.hypot(x - (end - 0.225), y - p) < 0.28)   // roof posts
}

// Walk collision: inside the walls and clear of furniture (a camera is a
// point, so a smaller margin than the standing figure feels better). The
// staircase is intentionally walkable, so its footprint is skipped.
function walkClear(x, y) {
  if (inTerraceDoor(x, y) || onTerrace(x, y)) return true
  if (!insideRoomClear(x, y)) return false
  if (headroomAt(x, y) < 1.75) return false          // eye height 1.65 under the slope
  if (x > STAIR_X1 - 0.1 && x < STAIR_RAIL.startX + 0.1 && Math.abs(y - STAIR_RAIL.y) < 0.15) return false   // stair railing
  for (const [x1, y1, x2, y2] of blockedRects()) {
    if (x1 === STAIR_X1 && y1 === STAIR_Y1 && x2 === STAIR_X2 && y2 === STAIR_Y2) continue
    const nx = Math.max(x1, Math.min(x, x2))
    const ny = Math.max(y1, Math.min(y, y2))
    const dx = x - nx, dy = y - ny
    if (dx * dx + dy * dy < 0.18 * 0.18) return false
  }
  return true
}

const WORLD_UP = new THREE.Vector3(0, 1, 0)

// Neither the sun nor the lamps move, so the shadows are only redrawn when something that
// casts them has changed (redraw.js), on load and on day / night. Redrawing them every
// frame would multiply the draw calls while walking.
function StillShadows({ night, walk }) {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene)
  const due = useRef(false)
  useEffect(() => {
    const timers = new Set()
    const stop = onShadowsChanged(after => {
      const t = setTimeout(() => { timers.delete(t); due.current = true; invalidate() }, after)
      timers.add(t)
    })
    gl.shadowMap.autoUpdate = false
    return () => { stop(); timers.forEach(clearTimeout); gl.shadowMap.autoUpdate = true }
  }, [gl])
  useEffect(() => { shadowsChanged(0, 300, 1200) }, [night, walk])
  useEffect(() => { invalidate() })                // whatever else changed in the scene
  useFrame(() => {
    if (!due.current) return
    due.current = false
    scene.traverse(o => { if (o.isLight && o.shadow) o.shadow.needsUpdate = true })
    gl.shadowMap.needsUpdate = true
  })
  return null
}

// Every lamp costs time on every pixel, also behind a wall or floor, and more so with
// shadows. Only those that matter where you stand give light (all fixtures look lit), and
// always the same number, outside too: 4 round ones with shadows, 2 spots without.
// Another number needs other shaders, which stalls the picture (see NightReady). A lamp
// that comes on gets its shadows drawn first, if they are out of date.
const LAMPS = {
  ground: ['living', 'dining', 'nook', 'hall', 'kitchen'],
  back:   ['living', 'dining', 'nook', 'bath', 'kitchen'],      // nook and bathroom
  stairs: ['hall', 'front', 'back', 'dining', 'kitchen'],
  top:    ['hall', 'front', 'back', 'dining', 'reading'],
  front:  ['living', 'dining', 'nook', 'front', 'kitchen'],     // seen from outside: through these windows
  rear:   ['living', 'nook', 'bath', 'back', 'kitchen'],
}
function useLamps(night) {
  const scene = useThree(s => s.scene), lamps = useRef([])
  useLayoutEffect(() => {
    lamps.current = []
    scene.traverse(o => { if (o.isPointLight || o.isSpotLight) lamps.current.push(o) })
  }, [scene, night])
  return lamps
}
function lightOnly(gl, lamps, wanted) {
  for (const o of lamps) {
    o.visible = wanted(o)
    if (o.isSpotLight) o.castShadow = false
    if (o.visible && o.castShadow && o.shadow.needsUpdate) gl.shadowMap.needsUpdate = true
  }
}
const lampAt = new THREE.Vector3()
function lampsNear(gl, lamps, ground, y, cy) {
  const zone = ground > UP_FLOOR - 0.3 ? 'top' : ground > UP_FLOOR / 2 ? 'stairs' : y < STEP_Y ? 'back' : 'ground'
  const mid = (UPSTAIRS.hall.y1 + UPSTAIRS.hall.y2) / 2
  lightOnly(gl, lamps, o => LAMPS[zone].includes(o.name)
    // of the reading lamps the two on your side of the hall
    && (o.name !== 'reading' || (o.getWorldPosition(lampAt).z + cy > mid) === (y > mid)))
}

// Has the shaders for the lamps of the night built ahead, shortly after loading, so that
// the switch to night does not stall: compiles the scene with as many lamps in it, dark.
function NightReady() {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene), camera = useThree(s => s.camera)
  useEffect(() => {
    const t = setTimeout(() => {
      mirrorReady(gl, scene, camera)
      if (scene.getObjectByProperty('isPointLight', true)) return            // night already
      const lamps = new THREE.Group()
      for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#fff', 0); l.castShadow = !PHONE; lamps.add(l) }
      for (let i = 0; i < 2; i++) lamps.add(new THREE.SpotLight('#fff', 0))
      scene.add(lamps)
      gl.compile(scene, camera)
      mirrorReady(gl, scene, camera)
      scene.remove(lamps)
    }, 1500)
    return () => clearTimeout(t)
  }, [gl, scene, camera])
  return null
}

// ── First-person walk-through ─────────────────────────────────────
// Desktop: mouse-look (pointer lock) + WASD walk, ←/→ turn.
// Touch: drag to look, a joystick drives the same input ref.
function WalkControls({ cx, cy, inputRef, isTouch, night }) {
  const camera = useThree(s => s.camera), gl = useThree(s => s.gl), size = useThree(s => s.size)
  const lamps = useLamps(night)
  const EYE = 1.65
  const SPEED = 2.4   // m/s
  const TURN = 1.8    // rad/s
  const vel = useRef(new THREE.Vector3()), spin = useRef(0)   // eased speed
  const yaw = useRef(0), pitch = useRef(0)
  const ground = useRef(0)                 // floor height under the camera
  const applyLook = () =>
    camera.quaternion.setFromEuler(new THREE.Euler(pitch.current, yaw.current, 0, 'YXZ'))

  // Wide view indoors: about 104° across, within limits for very wide or upright screens.
  useEffect(() => {
    const { fov, near } = camera
    const tall = 2 * Math.atan(Math.tan(52 * Math.PI / 180) * size.height / size.width) * 180 / Math.PI
    camera.fov = Math.max(66, Math.min(88, tall))
    camera.near = 0.05                     // walls close by stay whole at the edges
    camera.updateProjectionMatrix()
    invalidate()
    return () => { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix() }
  }, [camera, size.width, size.height])

  useEffect(() => {
    for (const k in inputRef.current) inputRef.current[k] = false   // clear stale held keys
    // start in the open lane between couch and dining, looking into the room
    ground.current = 0
    camera.position.set(4.0 - cx, EYE, 7.3 - cy)
    if (isTouch) { yaw.current = 0; pitch.current = 0; applyLook() }
    else camera.lookAt(4.0 - cx, EYE, 4.8 - cy)
    const down = e => { inputRef.current[e.code] = true; invalidate() }
    const up   = e => { inputRef.current[e.code] = false; invalidate() }
    const drop = () => { for (const k in inputRef.current) inputRef.current[k] = false }   // key-ups are lost while unfocused
    window.addEventListener('blur', drop)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', drop)
    }
  }, [camera, cx, cy, isTouch, inputRef])

  // Touch: one-finger drag rotates the view (yaw + clamped pitch).
  useEffect(() => {
    if (!isTouch) return
    const el = gl.domElement
    // follow one finger that started on the model; the other may hold the joystick
    let lx = 0, ly = 0, finger = null
    const mine = e => [...e.changedTouches].find(t => t.identifier === finger)
    const start = e => {
      if (finger !== null) return
      const t = e.changedTouches[0]
      finger = t.identifier; lx = t.clientX; ly = t.clientY
    }
    const move = e => {
      e.preventDefault()
      const t = mine(e)
      if (!t) return
      yaw.current   -= (t.clientX - lx) * 0.005
      pitch.current  = Math.max(-1.2, Math.min(1.2, pitch.current - (t.clientY - ly) * 0.005))
      lx = t.clientX; ly = t.clientY
      applyLook()
      invalidate()
    }
    const end = e => { if (mine(e)) finger = null }
    el.addEventListener('touchstart', start, { passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [isTouch, camera, gl])

  useFrame((_, frame) => {
    const delta = Math.min(frame, 0.05)      // a stalled frame must not become a leap
    const k = inputRef.current
    // forward, sideways (right) and turn (left), each -1..1
    let f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + (k.stickY || 0)
    let r = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + (k.stickX || 0)
    const t = (k.ArrowLeft ? 1 : 0) - (k.ArrowRight ? 1 : 0)
    const size = Math.hypot(f, r)
    if (size > 1) { f /= size; r /= size }

    spin.current += (t * TURN - spin.current) * (1 - Math.exp(-delta * 12))
    if (Math.abs(spin.current) > 0.01) {
      if (isTouch) { yaw.current += spin.current * delta; applyLook() }
      else camera.rotateOnWorldAxis(WORLD_UP, spin.current * delta)
    }

    // ease towards the wanted speed: soft start, slightly quicker stop
    const ahead = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize()
    const right = new THREE.Vector3().crossVectors(ahead, WORLD_UP)
    const want = ahead.multiplyScalar(f * SPEED).addScaledVector(right, r * SPEED)
    const v = vel.current.lerp(want, 1 - Math.exp(-delta * (size ? 8 : 12)))
    if (v.lengthSq() > 0.0004) {
      const step = (dx, dz) => {
        const nx = camera.position.x + dx, nz = camera.position.z + dz
        const curG = ground.current
        if (!(isUp(curG) ? walkClearUp : walkClear)(nx + cx, nz + cy)) return false
        // only allow a small height change per step, so you can't hop onto
        // an elevated tread from the side — you must walk up from the bottom.
        const newG = groundHeight(nx + cx, nz + cy, curG)
        if (Math.abs(newG - curG) > 0.30) return false
        camera.position.x = nx; camera.position.z = nz; ground.current = newG; return true
      }
      if (!step(v.x * delta, v.z * delta)) {              // slide along what is in the way
        if (!step(v.x * delta, 0)) {
          // caught on the end of the railing or the wall beside the stairs: ease past it
          const side = Math.abs(want.x) > SPEED * 0.3 ? towardLane(camera.position.x + cx, camera.position.z + cy) : 0
          v.x = 0
          if (side) v.z = side * SPEED * 0.4
        }
        if (!step(0, v.z * delta)) v.z = 0
      }
    }
    // ride the stair ramp (or stay at eye height on the current floor)
    camera.position.y += (ground.current + EYE - camera.position.y) * (1 - Math.exp(-delta * 15))
    lampsNear(gl, lamps.current, ground.current, camera.position.z + cy, cy)
    // keep drawing until everything has come to rest
    if (f || r || t || Math.abs(spin.current) > 0.01 || v.lengthSq() > 0.0004
        || Math.abs(ground.current + EYE - camera.position.y) > 0.001) invalidate()
  })

  return isTouch ? null : <PointerLockControls />
}

// On-screen joystick (touch): writes stickX / stickY (-1..1, forward is +) into inputRef.
function Joystick({ inputRef }) {
  const R = 58, KNOB = 27
  const knob = useRef()
  const put = (x, y) => {
    inputRef.current.stickX = x; inputRef.current.stickY = -y
    invalidate()
    knob.current.style.transform = `translate(${x * (R - KNOB)}px, ${y * (R - KNOB)}px)`
  }
  const track = e => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const b = e.currentTarget.getBoundingClientRect()
    const x = (e.clientX - b.left - R) / (R - 12), y = (e.clientY - b.top - R) / (R - 12)
    const d = Math.hypot(x, y)
    if (d < 0.12) put(0, 0)                               // small dead zone
    else put(x / Math.max(1, d), y / Math.max(1, d))
  }
  const release = () => put(0, 0)
  return (
    <div
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); track(e) }}
      onPointerMove={track} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onContextMenu={e => e.preventDefault()}
      aria-label="Walk"
      style={{
        position: 'absolute', bottom: 64, left: 20, width: 2 * R, height: 2 * R, borderRadius: '50%',
        background: 'rgba(0,0,0,0.28)', border: '2px solid rgba(255,255,255,0.6)', boxSizing: 'border-box',
        display: 'grid', placeItems: 'center',
        touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
      }}
    >
      <div ref={knob} style={{ width: 2 * KNOB, height: 2 * KNOB, borderRadius: '50%', pointerEvents: 'none',
                               background: 'rgba(255,255,255,0.88)', boxShadow: '0 1px 4px rgba(0,0,0,0.35)' }} />
    </div>
  )
}

export default function Cabin3D() {
  const [tileIdx, setTileIdx] = useState(0)
  const tile = FLOOR_OPTIONS[tileIdx]
  const [slatIdx, setSlatIdx] = useState(0)
  const slat = SLAT_OPTIONS[slatIdx]
  const [cladIdx, setCladIdx] = useState(0)
  const clad = CLADDING_OPTIONS[cladIdx]
  const [walk, setWalk] = useState(false)
  const [night, setNight] = useState(false)          // by night every lamp is on, by day none
  const [personAt, setPersonAt] = useState([2.4, 4.0])
  const walkInput = useRef({})
  const isTouch = useMemo(() => typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window), [])
  const cx = W_BOTTOM / 2
  const cy = H_LEFT / 2

  // World intersection point → plan coords (undo the centering group offset).
  // group is at [-cx, 0, -cy]; inside it world = offset + (planX, 0, planY).
  const handlePick = (point) => {
    if (walk) return                       // in walk mode a click locks the pointer
    const planX = point.x + cx
    const planY = point.z + cy
    if (insideRoom(planX, planY) && headroomAt(planX, planY) >= 1.80 && !hitsItem(planX, planY)) setPersonAt([planX, planY])
  }

  return (
    <div style={{ width: '100%', height: '85vh', background: '#1a1f2a', borderRadius: 12, overflow: 'hidden', position: 'relative' }}>
      <Canvas shadows gl={TONES} frameloop="demand" dpr={[1, walk || night ? 1.5 : 2]} camera={{ position: [9, 9, 11], fov: 42, far: 60000 }}>
        <Surroundings night={night} />
        <Environment files={sunsetUrl} />

        {/* Center the model on the world origin */}
        <group position={[-cx, 0, -cy]}>
          <FloorTile.Provider value={tile}>
          <group name="mirrored">            {/* the bathroom mirror shows all this (Glass.jsx) */}
          <Floor onPick={handlePick} tile={tile} />
          {/* top & bottom walls: tops clipped to the roof slope */}
          <ClippedXWall x1={0} x2={W_TOP}    wy={0}      outward={-1} opacity={1} op={TOP_WINDOW_OP} />
          <ClippedXWall x1={0} x2={W_BOTTOM} wy={H_LEFT} outward={1} opacity={1} op={ENTRANCE_OP} />
          <KneeWall opacity={1} />
          <GroundSkirting openings={OPENINGS} tile={tile} />
          <SlopeLining opacity={1} />
          <RecessedOpening op={TOP_WINDOW_OP} outward={-1} />
          <RecessedOpening op={BATH_WINDOW_OP} outward={-1} />
          <RecessedOpening op={ENTRANCE_OP} outward={1} />
          <Merged rev={`${slat.color}`}>
            <Studs />
            <TieBeams />
            <CrossJoists />
            <BathroomJoists />
            <HallJoists />
            <Staircase />
            <StairRailing color={slat.color} />
            <Kitchen3D />
            <Bar3D />
            <Couch3D />
            <CoffeeTable3D />
            <Sideboard3D />
            <CoatRack />
            <Tv3D />
            <SocketPlate count={COUNTER_SOCKET.count} position={[COUNTER_SOCKET.x, COUNTER_SOCKET.fromFloor, COUNTER_SOCKET.y]}
                         rotation={[0, COUNTER_SOCKET.turn, 0]} />
            <SocketPlate count={TV_SOCKET.count} position={[TV_SOCKET.x, TV_SOCKET.fromFloor, TV_SOCKET.y]} rotation={[0, TV_SOCKET.turn, 0]} />
            <SocketPlate count={BACK_SOCKET.count} position={[BACK_SOCKET.x, BACK_SOCKET.fromFloor, BACK_SOCKET.y]} />
            <SocketPlate count={STAIR_SOCKET.count} vertical position={[STAIR_SOCKET.x, STAIR_SOCKET.fromFloor, STAIR_SOCKET.y]} />
          </Merged>
          {/* remaining vertical walls (not under the slope) stay full height */}
          {WALL_SEGMENTS.filter(s => s.id !== 'top' && s.id !== 'bottom').map(seg => (
            <Wall key={seg.id} from={seg.from} to={seg.to} height={WALL_HEIGHT}
                  out={seg.out} thick={seg.thick} ext={seg.ext} opacity={1}
                  openings={OPENINGS.filter(o => o.wall === seg.id)} />
          ))}
          <Bathroom tile={tile} opacity={1} onPick={handlePick} night={night} />
          <CeilingLight name="bath" position={[BATH_LIGHT.x, JOIST_BOTTOM, BATH_LIGHT.y]} on={night} />
          <DrywallCeiling />
          <BathroomDrywall />
          <KitchenSpots on={night} />
          <StairLinkDrywall />
          </group>
          {/* <DiningTable3D /> — swapped for the bar; keep for later */}
          <JoistPendant name="dining" on={night} cx={BAR.cx} cy={BAR.cy} coneBottom={1.72} />
          <JoistPendant name="living" on={night} cx={COFFEE.cx} cy={COFFEE.cy}
                                      coneBottom={JOIST_BOTTOM + JOIST_REVEAL - COFFEE.lampDrop} />
          {/* flush floor socket under the coffee table */}
          <mesh position={[FLOOR_SOCKET.cx, 0.004, FLOOR_SOCKET.cy]}>
            <boxGeometry args={[FLOOR_SOCKET.size, 0.008, FLOOR_SOCKET.size]} />
            <meshStandardMaterial color="#8d9196" roughness={0.35} metalness={0.7} />
          </mesh>
          <Exterior cladding={clad.color} />
          <Twin cladding={clad.color} />
          {TRIPLE_PLATES.map(p => (
            <group key={p.id} position={[p.x, 0, p.y]} rotation={[0, p.turn, 0]}>
              <SocketPlate count={TRIPLE.count} position={[0, TRIPLE.socketH, 0]} />
              <SwitchPlate count={p.gangs.length} position={[0, TRIPLE.switchH, 0]} />
            </group>
          ))}
          <WallSwitch x={NOOK_SWITCH.x} y={NOOK_SWITCH.y} out={1} />
          <JoistPendant name="nook" on={night} {...NOOK_LIGHT} />
          <SwitchPlate position={[BATH_SWITCH.x, BATH_SWITCH.fromFloor, BATH_SWITCH.y]} rotation={[0, BATH_SWITCH.turn, 0]} />
          {/* foot of the stairs: two-way switch for the hall light upstairs */}
          <WallSwitch x={STAIR_SWITCH.x} y={STAIR_SWITCH.y} out={1} />
          <group position={[0, UP_FLOOR, 0]}><UpstairsModel solid lampsOn={night} /></group>
          {!walk && <Person at={personAt} />}
          </FloorTile.Provider>
        </group>

        <StillShadows night={night} walk={walk} />      {/* after the lamps */}
        <NightReady />
        <FpsCounter />
        {walk
          ? <WalkControls cx={cx} cy={cy} inputRef={walkInput} isTouch={isTouch} night={night} />
          : <OrbitCam cx={cx} cy={cy} night={night} />}
      </Canvas>
      {!isTouch && <FpsLabel style={{ position: 'absolute', bottom: 24, right: 16 }} />}
      <div style={{ position: 'absolute', top: 16, right: 16, left: 16, display: 'flex', flexWrap: 'wrap',
                    justifyContent: 'flex-end', gap: 8, pointerEvents: 'none' }}>
        <button
          onClick={() => setWalk(w => !w)}
          style={{
            pointerEvents: 'auto',
            padding: '7px 14px', borderRadius: 6, cursor: 'pointer',
            border: '1px solid rgba(255,255,255,0.15)',
            background: walk ? '#86c98a' : 'rgba(0,0,0,0.45)',
            color: walk ? '#1a1f2a' : '#cbd5e1',
            fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: 600,
            backdropFilter: 'blur(8px)',
          }}
        >
          {walk ? 'Exit walk' : 'Walk inside'}
        </button>
        <button
          onClick={() => setNight(n => !n)}
          title="Day: lamps off · Night: all lamps on"
          style={{
            pointerEvents: 'auto',
            padding: '7px 14px', borderRadius: 6, cursor: 'pointer',
            border: '1px solid rgba(255,255,255,0.15)',
            background: night ? '#2b3a63' : '#ffe08a', color: night ? '#e6ecff' : '#3b2f0b',
            fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: 600,
          }}
        >
          {night ? '☾ Night' : '☀ Day'}
        </button>
        <button
          onClick={() => setTileIdx(i => (i + 1) % FLOOR_OPTIONS.length)}
          title="Switch floor tile"
          style={{
            pointerEvents: 'auto',
            padding: '7px 14px', borderRadius: 6, cursor: 'pointer',
            border: '1px solid rgba(255,255,255,0.15)',
            background: 'rgba(0,0,0,0.45)', color: '#cbd5e1',
            fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: 600,
            backdropFilter: 'blur(8px)',
          }}
        >
          <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, marginRight: 7,
                         verticalAlign: -1, background: tile.color, border: '1px solid rgba(255,255,255,0.4)' }} />
          Floor: {tile.name}
        </button>
        <button
          onClick={() => setSlatIdx(i => (i + 1) % SLAT_OPTIONS.length)}
          title="Switch stair slat color"
          style={{
            pointerEvents: 'auto',
            padding: '7px 14px', borderRadius: 6, cursor: 'pointer',
            border: '1px solid rgba(255,255,255,0.15)',
            background: 'rgba(0,0,0,0.45)', color: '#cbd5e1',
            fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: 600,
            backdropFilter: 'blur(8px)',
          }}
        >
          <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, marginRight: 7,
                         verticalAlign: -1, background: slat.color, border: '1px solid rgba(255,255,255,0.4)' }} />
          Slats: {slat.name}
        </button>
        {!walk && (
          <button
            onClick={() => setCladIdx(i => (i + 1) % CLADDING_OPTIONS.length)}
            title="Switch the WPC color outside"
            style={{
              pointerEvents: 'auto',
              padding: '7px 14px', borderRadius: 6, cursor: 'pointer',
              border: '1px solid rgba(255,255,255,0.15)',
              background: 'rgba(0,0,0,0.45)', color: '#cbd5e1',
              fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: 600,
              backdropFilter: 'blur(8px)',
            }}
          >
            <span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, marginRight: 7,
                           verticalAlign: -1, background: clad.color, border: '1px solid rgba(255,255,255,0.4)' }} />
            WPC: {clad.name}
          </button>
        )}
        {isTouch && <FpsLabel />}            {/* the hint fills the bottom of a phone */}
      </div>
      {walk && !isTouch && (
        <div style={{
          position: 'absolute', top: '50%', left: '50%', width: 7, height: 7,
          marginLeft: -3.5, marginTop: -3.5, borderRadius: '50%',
          background: 'rgba(255,255,255,0.75)', boxShadow: '0 0 0 1px rgba(0,0,0,0.4)',
          pointerEvents: 'none',
        }} />
      )}
      {walk && isTouch && <Joystick inputRef={walkInput} />}
      <div style={{
        position: 'absolute', bottom: 24, left: isTouch ? 16 : 24, maxWidth: 'calc(100% - 32px)', boxSizing: 'border-box',
        color: '#cbd5e1', fontFamily: 'system-ui, sans-serif', fontSize: 12,
        background: 'rgba(0,0,0,0.4)', padding: '6px 10px', borderRadius: 6,
        backdropFilter: 'blur(8px)',
      }}>
        {walk
          ? (isTouch
              ? 'Joystick to walk · drag to look'
              : 'W A S D walk · ← → turn · click for mouse-look · Esc to release')
          : isTouch ? 'Drag to orbit · pinch to zoom' : 'Drag to orbit · Scroll to zoom'}
        {isTouch ? ' · ' : '  ·  Area ≈ '}{FLOOR_AREA.toFixed(1)} m²
      </div>
    </div>
  )
}
