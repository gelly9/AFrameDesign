// Single source of truth for the cabin geometry.
// Both the 2D floor plan and the 3D view read from this module.
// All measurements are in METERS.

// ── Wall dimensions ───────────────────────────────────────────────
export const W_TOP    = 3.30   // top (back) wall
export const H_LEFT   = 8.08   // left wall — re-measured (A-frame side, slopes down to floor in 3D)
export const W_BOTTOM = 6.72   // bottom (front) wall — re-measured
export const H_RIGHT  = 4.92   // right outer wall — re-measured: 0.10 + 0.96 + 1.33 + 1.20 + 1.33
export const STEP_Y   = H_LEFT - H_RIGHT   // 3.16m — inner step vertical (derived)
export const STEP_W   = W_BOTTOM - W_TOP   // 3.42m — inner step horizontal (derived)

// Tape-measured values checked against the totals (W_BOTTOM, H_LEFT). The model uses
// the derived length; the views flag any difference in red.
export const STEP_W_MEASURED         = 3.42  // confirmed; 3.30 + 3.42 = 6.72
export const BATH_WALL_MEASURED      = 3.12  // re-measured; 3.12 + 0.04 + 4.92 = 8.08
export const ENTRANCE_RIGHT_MEASURED = 1.37  // confirmed; 1.41 + 3.94 + 1.37 = 6.72
// Dimension label: plain when measured = modelled, "measured ≠ needed" otherwise.
export const isOff = (measured, actual) => Math.abs(measured - actual) > 0.005
export const measuredLabel = (measured, actual) =>
  isOff(measured, actual) ? `${measured.toFixed(2)} ≠ ${actual.toFixed(2)}` : actual.toFixed(2)

// ── 3D structure (will be tunable later) ──────────────────────────
export const WALL_HEIGHT = 2.50  // straight vertical walls
export const PEAK_HEIGHT = 5.00  // A-frame peak above the floor
export const ROOF_THICK  = 0.10  // visual roof slab thickness

// ── L-shape footprint (clockwise from top-left) ───────────────────
export const ROOM_POLYGON = [
  [0,        0      ],
  [W_TOP,    0      ],
  [W_TOP,    STEP_Y ],
  [W_BOTTOM, STEP_Y ],
  [W_BOTTOM, H_LEFT ],
  [0,        H_LEFT ],
]

// Wall thickness, and how the sketch dimensions are interpreted.
// ROOM_POLYGON is the INTERIOR (clear) face — your sketch numbers are
// the usable inside distances. Walls are built OUTWARD from this line.
export const WALL_THICK = 0.20

// The inner step wall is 4cm thicker, on its living-room side. STEP_Y is its
// living-room face; the bathroom wall is measured up to the line 4cm behind it.
export const STEP_WALL_EXTRA = 0.04
export const STEP_WALL_THICK = WALL_THICK + STEP_WALL_EXTRA   // 0.24m
export const BATH_WALL       = STEP_Y - STEP_WALL_EXTRA       // 3.12m

// Point-in-polygon (used to orient outward wall normals)
function _pip(x, y, poly) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (((yi > y) !== (yj > y)) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
  }
  return c
}

// ── Wall segments (used by the 3D view to build vertical walls) ──
// The LEFT wall (8.08m) is intentionally omitted — it's the A-frame
// slope meeting the floor, not a vertical wall.
// Each segment gets a unit OUTWARD normal `out` (plan coords).
// `ext` = how far the 3D wall runs past its from/to end to close the corner.
// At the bathroom/step corner the walls point INTO the room, so nothing may
// run past it: innerVert stops at the back of the step wall instead.
export const WALL_SEGMENTS = [
  { id: 'top',         from: [0,        0      ], to: [W_TOP,    0      ] },
  { id: 'innerVert',   from: [W_TOP,    0      ], to: [W_TOP,    STEP_Y ], ext: [WALL_THICK, -STEP_WALL_THICK] },
  { id: 'innerHoriz',  from: [W_TOP,    STEP_Y ], to: [W_BOTTOM, STEP_Y ], thick: STEP_WALL_THICK, ext: [0, 0] },
  { id: 'right',       from: [W_BOTTOM, STEP_Y ], to: [W_BOTTOM, H_LEFT ], ext: [STEP_WALL_THICK, WALL_THICK] },
  { id: 'bottom',      from: [W_BOTTOM, H_LEFT ], to: [0,        H_LEFT ] },
].map(seg => {
  const [ax, ay] = seg.from
  const [bx, by] = seg.to
  const dx = bx - ax, dy = by - ay
  const len = Math.hypot(dx, dy)
  let nx = -dy / len, ny = dx / len            // one normal
  const mx = (ax + bx) / 2, my = (ay + by) / 2
  if (_pip(mx + nx * 0.02, my + ny * 0.02, ROOM_POLYGON)) { nx = -nx; ny = -ny }
  return { ...seg, out: [nx, ny] }
})

// All window frames (and the entrance glazing and terrace door) sit this far behind the
// inner wall face, leaving a reveal on the room side.
export const WINDOW_RECESS = 0.10

// ── Entrance (bottom wall) — A-frame glass facade, 4 panels + transom ─
// Only the two panels on the kitchen side open (double door); the two next
// to the TV corner are fixed windows.
export const ENTRANCE = {
  wall: 'bottom',
  fromLeft: 1.41,
  width:    3.94,
  height:   2.40,     // ESTIMATE from a photo of the front (was 2.10) — not measured
  post:     0.24,     // wide post in the middle, between windows and doors
  recess:   WINDOW_RECESS,
  glass:    true,
  cols:     4,
  doorCols: [2, 3],   // 0-based, from the left
  transom:  0.15,     // bar at ≈2.04, from the same photo
}

// ── Terrace door (right wall) ─────────────────────────────────────
// 0.10m below the inner step wall (STEP_Y), 0.96m wide.
export const TERRACE_DOOR = {
  wall: 'right',
  fromTop: 0.10,       // gap below the inner step wall (STEP_Y)
  width:   0.96,
  height:  2.10,
  recess:  WINDOW_RECESS,
}

// ── Bathroom door (inner step wall) ──────────────────────────────
export const BATHROOM_DOOR = {
  wall: 'innerVert',
  fromBottom: 0.44,    // from the end of the bathroom wall (BATH_WALL)
  width:      0.85,
  height:     2.10,
  swing:      'right',
}

// ── Window on right wall (1.33m from bottom, 1.20m tall) ──────────
export const RIGHT_WINDOW = {
  wall:       'right',
  fromBottom: 1.33,
  width:      1.20,    // vertical span on the plan
  height:     1.20,    // physical height of the window
  sillHeight: 0.90,
  recess:     WINDOW_RECESS,
}

// ── Window on top wall (1.13m from right, 0.70m wide, 1.60m tall) ──
export const TOP_WINDOW = {
  wall:      'top',
  fromRight: 1.13,
  width:     0.70,
  height:    1.90,    // from a photo of the back, scaled off the beams (was 1.60) — not measured
  sillHeight: 0.37,   // re-measured from the finished floor
  recess:    WINDOW_RECESS,
}

// ── Wood studs (15×15 cm posts, 2.32m tall) ───────────────────────
export const STUD_SIZE   = 0.15
export const STUD_HEIGHT = 2.32   // floor → underside of the tie beams (re-measured, on the new screed)
// All positions are measured to the stud's CENTER, in both x and y.
export const STUDS = [
  { id: 'S1', cx: W_BOTTOM - 1.24, cy: H_LEFT - 2.95 },
  { id: 'S2', cx: 1.34,            cy: 3.35          },
  { id: 'S3', cx: 1.34,            cy: H_LEFT - 3.05 },
]

// ── Staircase ─────────────────────────────────────────────────────
// 1.00m wide × 2.50m run, running horizontally. Starts low at the
// terrace door (right end) and ascends to the LEFT. Sits against the
// inner step wall (top edge at y = STEP_Y); right edge 1.30m from right wall.
// The top lands on the edge of the upstairs hall. The run follows from that and
// the 1.30m start — NOT MEASURED on the floor (the first sketch model had 2.50).
export const UP_WIDTH = 3.78                           // upstairs, between the slopes at floor level
export const UP_X1 = (W_BOTTOM - UP_WIDTH) / 2         // ESTIMATE: centered on the house
export const UP_HALL_LENGTH = 1.92
const STAIR_RUN = W_BOTTOM - 1.30 - (UP_X1 + UP_HALL_LENGTH)   // 2.03
export const STAIR = {
  width: 1.00,                       // extent across travel (y)
  run:   STAIR_RUN,                  // extent along travel (x)
  gapFromRightWall: 1.30,            // right edge offset left of W_BOTTOM
  treadDepth: STAIR_RUN / 10,        // tread spacing (10 steps)
  ascend: 'left',                    // rises toward the left (door is on the right)
}
// Derived footprint (plan coords)
export const STAIR_X2 = W_BOTTOM - STAIR.gapFromRightWall               // 5.42 (right)
export const STAIR_X1 = STAIR_X2 - STAIR.run                            // 3.39 (left)
export const STAIR_Y1 = STEP_Y                                         // 3.16 (against inner wall)
export const STAIR_Y2 = STAIR_Y1 + STAIR.width                          // 4.16 (bottom)

// ── Kitchen run ───────────────────────────────────────────────────
// A single 3.20m straight run along the RIGHT wall, starting at the
// bottom (6.72m) wall and running up (north). Counter depth 0.60m.
// Unit 01 is at the bottom; 06 (fridge) at the top. Widths in meters.
export const KITCHEN = {
  wall:   'right',    // runs along x = W_BOTTOM
  anchor: 'bottom',   // first unit starts at y = H_LEFT
  depth:  0.60,       // counter depth (into the room, -x)
  units: [
    { id: '01', type: 'cabinet',    label: 'End cabinet, drawers',        w: 0.70 },
    { id: '02', type: 'dishwasher', label: 'Slim dishwasher, integrated', w: 0.45 },
    { id: '03', type: 'sink',       label: 'Undermount sink, single bowl', w: 0.80 },
    { id: '04', type: 'hob',        label: 'Induction hob + drawers',     w: 0.60 },
    { id: '05', type: 'counter',    label: 'Landing zone / buffer',       w: 0.25 },
    { id: '06', type: 'fridge',     label: 'Fridge column, full height',  w: 0.60 },
  ],
}
export const KITCHEN_RUN = KITCHEN.units.reduce((s, u) => s + u.w, 0)  // 3.20m

// ── Vertical drywall strip at the foot of the roof slope (left edge) ──
// Roof / sloped drywall pitch: ESTIMATE from two site photos (58–61°) — not measured
export const ROOF_PITCH_DEG = 60
export const KNEE_WALL_HEIGHT = 0.25   // ESTIMATE from a site photo (≈26cm, ±3cm) — not measured

// ── Kitchen ceiling spots (as installed) ──────────────────────────
// Centers: distance from the right wall, and from the front (entrance) wall.
export const KITCHEN_SPOTS = {
  fromRightWall: 0.50,                   // over the counter, 10cm inside its front edge
  fromFront: [0.95, 1.63, 2.32, 3.00],
}

// ── Kitchen upper (wall) cabinet ──────────────────────────────────
// 60cm wall cabinet on the right wall, just north of the window
// (which spans y 5.55–6.75), mounted above the counter.
export const KITCHEN_UPPER = {
  wall:   'right',
  width:  0.60,         // along the wall (y)
  depth:  0.32,         // into the room (x)
  height: 0.70,
  bottom: 1.45,         // underside height above the floor
  y1: H_LEFT - 3.30, y2: H_LEFT - 2.70,   // plan-y span (north of the window, 0.17m clear of it)
}

// ── Dining table ──────────────────────────────────────────────────
// 80 × 140 cm rectangle, long axis N-S (clears stud S1 to the east).
// Two chairs on each long (E/W) side.
export const DINING = {
  cx: 4.70, cy: H_LEFT - 2.175,  // center; the pendant hangs from the
                                 // joist over it (5.885)
  w: 0.80, d: 1.40,              // table top: 0.80 wide (x) × 1.40 long (y)
  seats: 4,
  chair: 0.45,          // chair footprint (square)
  chairGap: 0.06,       // gap between table edge and chair
}

// ── Breakfast bar (alternative to the dining table) ───────────────
// Rustic bar for four, two facing two: thick wood top on a slatted panel at each
// end, so the knees fit on both long sides. Its north end stops short of stud S1
// and it stands 0.50m west of it, to leave a way into the kitchen. The stools are kept
// under the top and only pulled out for sitting.
export const BAR = {
  cx: 4.60, cy: H_LEFT - 2.07,
  w: 0.60,             // depth (x)
  d: 1.40,             // length (y), 0.70 per person
  h: 1.05,             // bar height
  top: 0.05,           // top slab thickness
  legT: 0.08,          // thickness of the end panels
  stoolY: 0.31,        // stools this far either side of the middle (y)
  stoolIn: -0.115,     // edge of the top → stool center, pushed in (6.5cm stands out)
  stoolOut: 0.20,      // the same while someone sits there
  stoolR: 0.18,
  stoolH: 0.72,
}

// ── Couch ─────────────────────────────────────────────────────────
// L-shaped corner couch, parallel to the walls: the long part backs onto stud S3
// and looks at the front wall, the short part backs onto the bar. Its corner is
// opposite the corner TV, so every seat looks roughly at the screen. The right
// edge stays short of the entrance doors (x = 3.38), the front end clear of the
// table and of the way in along the windows.
export const COUCH = {
  x1: 0.95, x2: 3.25,                       // long part, 2.30; 0.98m to the bar stools, 0.67m in use
  y1: H_LEFT - 2.95, y2: H_LEFT - 1.10,     // short part, 1.85; back 2.5cm off S3
  d: 0.88, h: 0.80,                         // depth / back height
  backT: 0.18, armW: 0.10,
  longSeats: 2, shortSeats: 1,              // besides the corner seat
  fabric: '#d6a50f', fabricDk: '#bd8d06',   // loud mustard yellow, as asked
}
// Footprint: the long part with the corner, and the rest of the short part
export const COUCH_RECTS = [
  [COUCH.x1, COUCH.y1, COUCH.x2, COUCH.y1 + COUCH.d],
  [COUCH.x2 - COUCH.d, COUCH.y1 + COUCH.d, COUCH.x2, COUCH.y2],
]

// ── Coffee table ──────────────────────────────────────────────────
// Parallel to the TV: 0.37m from the couch's front end, and 0.55m from the TV cabinet so
// the cabinet's 0.53m doors can open fully.
export const COFFEE = {
  cx: 1.655, cy: H_LEFT - 0.975,
  w: 0.90,              // long axis (SE–NW at 45°)
  d: 0.45,              // short axis (toward the TV)
  h: 0.40,              // table height
  lampDrop: 0.51,       // pendant above it: ceiling drywall → bottom of the shade
  facing: 'northeast',  // aligned with the 45° diagonal
}

// ── Floor socket ──────────────────────────────────────────────────
// Power comes up through the floor at the coffee table. POSITION NOT MEASURED:
// placed under the table for now; set cx/cy and `measured` once known.
export const FLOOR_SOCKET = {
  cx: COFFEE.cx + 0.20, cy: COFFEE.cy + 0.20,
  size: 0.12,
  measured: false,
}

// ── Coffee corner ─────────────────────────────────────────────────
// Slim counter in the 1.53m clear gap between studs S2 and S3: two flat
// drawers under the top, open below with baskets on a low board, and a shelf
// for mugs fixed between the posts. The front stays just behind the posts' room-side faces (x = 1.415).
export const SIDEBOARD = {
  x1: 0.95, y1: 3.35 + STUD_SIZE / 2 + 0.015,   // back edge / 1.5cm off S2 (center y 3.35)
  d: 0.45,              // depth (x)
  l: 1.50,              // width between the posts (y)
  h: 0.90,              // counter height
  cols: 2, drawerH: 0.16,   // drawers side by side under the top
  baskets: 3, boardH: 0.14, // baskets on the low board (its top height)
  shelfH: 1.50, shelfD: 0.25, shelfFront: 1.32,   // mug shelf: top height, depth, front edge (x)
}

// ── TV / corner cabinet ───────────────────────────────────────────
// Low built-in cabinet filling the SW corner under the sloped drywall, its
// front at 45° toward the couch. Being only 0.35m high lets the screen sit
// deep in the corner before its upper edge meets the slope.
export const TV = {
  cx: 0.97, cy: H_LEFT - 0.50,  // screen center: x limited by the slope, y by the front wall
  panelW: 1.11, panelH: 0.62, panelSill: 0.43,  // 50" 16:9
  facing: 'northeast',          // screen faces the couch along the diagonal
  cabinetH: 0.35,
  // Cabinet outline (plan coords). The [2]→[3] edge is the front, centered on
  // the screen and ending short of the entrance glazing (x=1.41); small gaps
  // are left at the knee wall and the front wall for air and cables.
  footprint: [
    [0.10, H_LEFT - 0.03], [1.38, H_LEFT - 0.03], [1.38, H_LEFT - 0.16],
    [0.63, H_LEFT - 0.91], [0.10, H_LEFT - 0.91],
  ],
}

// ── Wi-Fi router ──────────────────────────────────────────────────
// On top of the TV cabinet, 25cm clear of the screen's back (the TV's metal
// back shields the signal). Typical router size, not a specific model.
export const ROUTER = {
  cx: 0.72, cy: H_LEFT - 0.25,
  w: 0.24, d: 0.15, h: 0.04,
  antennaH: 0.17,
  facing: TV.facing,
}

// ── Tie beams ─────────────────────────────────────────────────────
// 20×20cm beams sitting on top of the studs, running front-to-back.
// B1 spans the full depth over the x=1.34 studs (S2, S3); B2 spans from
// the inner step wall to the front over the single x=5.48 stud (S1).
// 20cm tall × 15cm wide section.
export const BEAMS = [
  { id: 'B1', x: 1.34,            width: 0.15, height: 0.20, y1: 0,      y2: H_LEFT },
  { id: 'B2', x: W_BOTTOM - 1.24, width: 0.15, height: 0.20, y1: STEP_Y, y2: H_LEFT },
]

// Floor → underside of the cross joists (re-measured, on the new screed).
// They are notched into the tie beams (top at 2.52m) by the difference.
export const JOIST_BOTTOM = 2.45
// Drywall between the joists sits this far above their undersides (→ 2.52m).
export const JOIST_REVEAL = 0.07

// Cross joists resting on beams B1 & B2, 20cm tall × 15cm wide. Evenly spaced through
// the whole house: positions from site photos, scaled off post S1 and the beams (±2cm).
// One sits right over S1; there is none at the front glazing.
export const JOIST = {
  spacing: 0.75,
  first:   0.635,  // center of the one nearest the back wall
  width:   0.15,   // along y
  height:  0.20,   // vertical
}
export const JOIST_YS = Array.from({ length: Math.floor((H_LEFT - JOIST.first) / JOIST.spacing) + 1 },
  (_, i) => JOIST.first + i * JOIST.spacing).filter(y => y + JOIST.width / 2 < H_LEFT)
// Where a pendant wanted at y goes: between two joists, or centered on the one in its way.
export const hangAt = y => {
  const joist = JOIST_YS.find(j => Math.abs(j - y) < JOIST.width / 2 + 0.06)
  return joist === undefined ? { y, top: JOIST_BOTTOM + JOIST_REVEAL } : { y: joist, top: JOIST_BOTTOM }
}

// ── Floor tiles ───────────────────────────────────────────────────
// Matte stone-look porcelain, long side along the room (y). The options can
// be switched in the 3D view; the first one is the default.
export const FLOOR_TILE = { w: 0.60, l: 1.20, joint: 0.003 }
export const FLOOR_OPTIONS = [
  { id: 'brown',     name: 'Brown',     color: '#77624f', grout: '#53443a' },
  { id: 'greige',    name: 'Greige',    color: '#a89b89', grout: '#7f7466' },
  { id: 'sandstone', name: 'Sandstone', color: '#bda682', grout: '#917d5f' },
  { id: 'graphite',  name: 'Graphite',  color: '#4b4a48', grout: '#2f2e2d' },
]

// ── Total floor area (m²) ─────────────────────────────────────────
export const FLOOR_AREA = W_TOP * H_LEFT + STEP_W * H_RIGHT

// ── Upstairs ──────────────────────────────────────────────────────
// Two rooms with a hall between them, from a hand sketch. Same plan coords as
// the ground floor. MEASURED: room depths, hall size, wall pieces, doors.
// The large room's wall is 20cm. The small room's is thicker, because it had to
// be brought flush with the inner step wall below it; it stands right on top of
// that wall, so it gets the same 24cm. End to end the rooms are then 8.35m, so
// both glazed ends sit within the 20cm outer walls (8.48m over the outside).
// The larger room is on the left going up, i.e. at the front.
const UP_BACK = 3.00, UP_HALL = 1.16, UP_FRONT = 3.75
const UP_BACK_WALL = STEP_WALL_THICK                   // 0.24
const UP_BACK_Y2 = STEP_Y - UP_BACK_WALL               // 2.92
const UP_FRONT_WALL = 0.20                             // confirmed
const UP_FRONT_Y1 = STEP_Y + UP_HALL + UP_FRONT_WALL   // 4.52
// Top of the upstairs floor: joists plus 5cm of flooring (ESTIMATE).
export const UP_FLOOR = JOIST_BOTTOM + JOIST.height + 0.05   // 2.70
export const UPSTAIRS = {
  x1: UP_X1, x2: UP_X1 + UP_WIDTH, width: UP_WIDTH,
  back:  { y1: UP_BACK_Y2 - UP_BACK, y2: UP_BACK_Y2, doorW: 0.81, wall: UP_BACK_WALL },
  hall:  { y1: STEP_Y, y2: STEP_Y + UP_HALL, length: UP_HALL_LENGTH },
  front: { y1: UP_FRONT_Y1, y2: UP_FRONT_Y1 + UP_FRONT, doorW: 0.82, wall: UP_FRONT_WALL },
  // Wall piece from the far (hall) end to the doors. ASSUMPTION: the 1.17 is at
  // the end away from the stairs, the only way the doors open off the hall.
  doorFrom: 1.17,
  doorH: 2.00,                                         // ESTIMATE
  pitchDeg: ROOF_PITCH_DEG,                            // ESTIMATE; the slopes start at the floor (photo)
  // From site photos of both rooms, scaled off the 15cm post (±10cm, NOT MEASURED):
  ceilingW: 0.45,                                      // flat strip along the top
  // Both end walls are fully glazed, split by a timber post and two bars. The panes between
  // the bars open (given), left and right of the post, in both rooms; hinged at the
  // post, handle on the sloped side (given); `sash` is their frame (estimate).
  glazing: { bars: [0.88, 1.87], barH: 0.14, frame: 0.09, thick: 0.07, post: 0.15, sash: 0.055 },
}
// Brown plank parquet in the rooms and the hall, laid toward the glazing.
export const UP_PARQUET = { w: 0.18, l: 2.00, color: '#80593a', joint: '#3b2616' }
// Double wall sockets, one per room, on the 1.80m side of the partition.
export const UP_SOCKET = {
  fromFloor: 0.35,           // center, given
  fromDoor: 0.20,            // center from the door opening, given
}
// Light switches, one per room, straight above the sockets (the door's handle side).
// A third one, for the hall light, is on the hall side of the back room's wall,
// same height and distance from the door, at the top of the stairs.
export const UP_SWITCH = { fromFloor: 1.10 }
// Triple horizontal sockets, each with a triple switch above it (kitchen spots,
// dining, living), beside both ways in. Socket height taken from the upstairs ones.
// `turn` is the plate's rotation: which way it faces. `gangs` run left to right, so
// that on both plates the kitchen button is on the kitchen's side.
export const TRIPLE = { count: 3, socketH: 0.35, switchH: 1.10 }
const DOOR_Y2 = STEP_Y + TERRACE_DOOR.fromTop + TERRACE_DOOR.width     // 4.22
export const TRIPLE_PLATES = [
  // right wall, centered between the terrace door and the kitchen
  { id: 'terrace', x: W_BOTTOM, y: (DOOR_Y2 + H_LEFT - KITCHEN_RUN) / 2, turn: -Math.PI / 2,
    gangs: ['living', 'dining', 'spots'] },                              // given
  // front wall, 0.23m from the entrance glazing toward the fridge
  { id: 'entrance', x: ENTRANCE.fromLeft + ENTRANCE.width + 0.23, y: H_LEFT, turn: Math.PI,
    gangs: ['spots', 'dining', 'living'] },
]
// Triple socket over the counter, level with the switch beside it; 0.40m from the
// window to its center.
export const COUNTER_SOCKET = {
  x: W_BOTTOM, y: H_LEFT - RIGHT_WINDOW.fromBottom - RIGHT_WINDOW.width - 0.40,   // 5.15
  fromFloor: TRIPLE.switchH, count: 3, turn: -Math.PI / 2,
}
// Double vertical socket on the step wall under the top of the stairs, 0.25m
// from the corner to its center (read off a screenshot).
export const STAIR_SOCKET = { x: W_TOP + 0.25, y: STEP_Y, fromFloor: TRIPLE.socketH, count: 2 }
// Above it, the switch of the light in front of the bathroom. There is no light
// there yet: its place, mid-area, is a PROPOSAL (the 3D view slides y to the
// nearest gap between joists).
export const NOOK_SWITCH = { x: STAIR_SOCKET.x, y: STEP_Y, fromFloor: 1.10 }
export const NOOK_LIGHT  = {
  cx: (1.34 + W_TOP) / 2, cy: BATH_WALL / 2,     // 2.32, 1.56
  coneBottom: 2.10,                              // a pendant one can walk under
}
// Triple horizontal socket on the back wall, between the window and the corner,
// 0.30m from the corner to its center.
export const BACK_SOCKET = { x: W_TOP - 0.30, y: 0, fromFloor: TRIPLE.socketH, count: 3 }
// Triple horizontal socket on the front wall behind the TV: hidden by the screen,
// beside the router, 8cm of plug room above the cabinet top.
export const TV_SOCKET = { x: 1.00, y: H_LEFT, fromFloor: 0.47, count: 3, turn: Math.PI }
// Stair railing: slats on the open side, from the treads to the ceiling, and
// an oak handrail along the wall. Two slats per tread leave 6cm between them.
export const STAIR_RAIL = {
  h: 0.90,                       // wall handrail over the treads' front edges, vertically
  r: 0.0225, wallGap: 0.05,      // its radius and distance from the wall
  y: STAIR_Y2 - 0.03,            // center line of the slats
  slat: 0.04, header: 0.04,      // slat section; thickness of the board on top
  startX: STAIR_X2 - 2 * STAIR.treadDepth,   // the two lowest treads (up to 0.54m) stay open
}
// Stair treads and wall handrail: oak, stained a little darker.
export const TREAD = { color: '#94683f', thick: 0.05, overhang: 0.05 }
// Slat colors to compare in 3D, the first is the default. White was rejected.
export const SLAT_OPTIONS = [
  { name: 'Black', color: '#1e1e1e' },     // window frames, stair stringer, lamps
  { name: 'Gray',  color: '#827e77' },     // warm, so it sits with the brown floor and oak
  { name: 'Olive', color: '#7c8559' },     // the kitchen's green
  { name: 'Oak',   color: TREAD.color },   // the treads
]
// Bathroom light switch, outside the bathroom on the door's handle side. Both
// measures given, to the center.
export const BATH_SWITCH = {
  x: W_TOP, y: BATH_WALL - BATHROOM_DOOR.fromBottom - BATHROOM_DOOR.width - 0.25,   // 1.58
  fromFloor: 1.10, turn: -Math.PI / 2,
}
// ── Bathroom ──────────────────────────────────────────────────────
// The corner behind the step wall. The roof comes down to the floor there as on
// the other side (mirrored: same pitch, same low vertical wall at its foot). Size
// FOLLOWS from the measured walls around it, not measured inside.
export const BATH = { x1: W_TOP + WALL_THICK, x2: W_BOTTOM, y1: 0, y2: STEP_Y - STEP_WALL_THICK }   // 3.22 × 2.92
export const BATH_DOOR_Y = [BATH_WALL - BATHROOM_DOOR.fromBottom - BATHROOM_DOOR.width, BATH_WALL - BATHROOM_DOOR.fromBottom]
// Fittings (PROPOSAL; the plumbing is not known): shower and toilet on the back
// wall, vanity opposite, all where one can stand upright.
export const BATH_FIT = {
  shower: { x1: BATH.x1, x2: BATH.x1 + 1.10, y1: 0, y2: FLOOR_TILE.l, glass: 0.55, head: 0.50 },   // front on the first tile joint (1.20); glass along the front, rest open; mixer and head on the window wall, `head` from the corner
  wc:     { cx: 4.95, w: 0.36, l: 0.54, box: 0.15, boxH: 1.15, boxW: 0.70 },     // wall-hung, on a boxed-in cistern, under the window
  vanity: { x1: 4.50, x2: 5.40, d: 0.46, h: 0.80 },
  mirror: { d: 0.70, h: 1.55 },
}
// Window over the toilet, in the back wall. Width given; height, sill and position from a
// photo of the back, scaled off the beams (±3cm) — not measured.
export const BATH_WINDOW = { cx: BATH_FIT.wc.cx, width: 0.70, height: 1.00, sillHeight: 1.29, recess: WINDOW_RECESS, tint: 0.5 }   // tint: lightly smoked glass, 0 clear to 1 black
// Pearl stucco (stucco di perla) on the vanity wall, colors from the user's picture.
export const BATH_STUCCO = { color: '#c6cac6', dark: '#a3aba7', light: '#e4e3de' }
export const BATH_LIGHT = { x: 4.60, y: 1.55 }
// The hall switch's two-way pair at the foot of the stairs, on the step wall, just in front of
// the first tread. Height given; x read off a screenshot.
export const STAIR_SWITCH = { x: STAIR_X2 + 0.06, y: STEP_Y, fromFloor: 1.10 }
// Coat hooks on the step wall between that switch and the terrace door.
export const COAT_RACK = {
  x1: 5.65, x2: 6.35, y: STEP_Y,     // 13cm off the switch, 37cm short of the corner
  h: 1.70, hooks: 5,
  d: 0.20,                           // how far the coats stick out
}
// Ceiling lights: one in the middle of each room and of the hall, under the ridge.
export const UP_LIGHT = { d: 0.30, h: 0.045 }
// Room doors: open into the rooms, hinged on the 1.17m (radiator) side. The slope
// allows a 2.00m leaf ~90° there (~86° at 58° pitch), so a floor stop is needed;
// at 90° the leaf stands just beside the radiator.
export const UP_DOOR = { open: 90, t: 0.04, frame: 0.03 }
// Platform beds against the glazing, wall to wall, head at the glass. The back
// room's platform is shallower to leave 0.88m in front of the door.
export const UP_BED = {
  w: 1.80, l: 2.00, t: 0.20, // mattress
  h: 0.30, top: 0.35,        // platform / top of the mattress: sunk 15cm, 5cm proud
  gap: 0.08,                 // off the glazing: clears the post, lets air pass
  depth: { back: 2.12, front: 2.30 },
  // natural oak boards: lighter than the parquet, matches the post and door frames
  wood: { w: 0.24, l: 2.40, color: '#c9a273', joint: '#8a6a45' },
  // Reading lamps standing on the platform beside the pillows
  lamp: { x: 1.12, y: 0.40 },        // from the center line / the glazing
  // Bedding drawers on both sides of the mattress, pulled out from the front.
  // Their length is limited by the free floor (0.78m at the back room's radiator).
  drawer: { x1: 1.03, x2: 1.73, h: 0.23, len: { back: 0.75, front: 1.20 } },   // x from the center line
}
// Upright radiators, one per room, on the partition's 1.17m piece beside the
// door. The slope limits the height there: the outer top corner clears it by 4cm.
export const UP_RADIATOR = { w: 0.40, h: 1.00, d: 0.10, fromFloor: 0.12, fromDoor: 0.08 }
// Air-conditioner indoor units, one per room, on the partition above the door.
// Centered under the ridge, not on the door: over the door's middle the slope
// would cut the corner off. Size: Daikin Stylish (FTXA), the smallest unit found
// that also comes in black.
export const UP_AC = { w: 0.798, h: 0.295, d: 0.189, bottom: 2.06 }
export const UP_CEILING = (UP_WIDTH - UPSTAIRS.ceilingW) / 2 * Math.tan(UPSTAIRS.pitchDeg * Math.PI / 180)   // 2.88
// Headroom above the upstairs floor at plan x.
export const upHeadroom = x =>
  Math.max(0, Math.min(UP_CEILING, Math.min(x - UPSTAIRS.x1, UPSTAIRS.x2 - x) * Math.tan(UPSTAIRS.pitchDeg * Math.PI / 180)))

// ── House from outside ────────────────────────────────────────────
// From a photo of the front, scaled off the 3.94m glazing: the roof comes down to the
// floor on both sides, except over the kitchen, where a low-pitched roof leaves the
// slope and runs on over the terrace. All ESTIMATES, NOT MEASURED.
export const HOUSE = {
  eave: 0.40,                          // roof foot outside the inner wall line
  roofT: 0.18,
  overFront: 0.90, overBack: 0.85,     // back: from its own photo
  leanTo: { pitchDeg: 8, under: 3.00, t: 0.16, over: 0.30 },   // underside height at the outer wall face
}
export const SITE = {
  terraceX2: 10.50,                    // the photo is cut off there; at least this far
  slabTop: -0.10, slabT: 0.35,
  ground: -0.25,                       // flat for now; really a hillside, with the slab on block pillars
}

// Where the house stands, read off a satellite picture (about ±0.5 m near the house,
// ±3° for the direction). `facing`: compass direction the front glazing looks to, so the
// terrace is on the north side. Plan coords. The latitude is rounded on purpose: this
// repository is public, so the exact place stays out of it.
export const PLACE = {
  latitude: 46.6, facing: 72,
  road: [[27.4,-15],[26.8,-8],[26.1,2.1],[25.2,9.9],[23.7,21.8],[19.6,26.9],[9.4,30.1],[-2.5,34.8],[-13.3,38.2],[-25.1,43],[-36.8,47.2],[-51.9,52],[-58,53.8],[-82,58],[-110,63],[-140,72]], roadW: 3.4,
  yard: [[22.9,11.9],[21.8,16.9],[17.6,16.6],[13.5,18.5],[12.9,22.6],[8.5,24.4],[3.5,25.7],[-0.5,18.2],[8.7,15.8],[16.6,13]],   // gravel
  // (it starts at the yard of the house behind, nothing goes further up; its far end is from a photo)
  tree: [9, 58.3],                      // the one large tree nearby
  // The same house once more, uphill behind this one (from a newer satellite picture, about
  // ±1 m): its middle, and how far it is turned clockwise. `yard`: the gravel between the two.
  twin: { cx: 9.5, cy: -29.1, turnDeg: 4.8 },
  twinYard: [[27.9,-13.8],[25,-11.1],[20.3,-12.6],[15.3,-12.9],[3.8,-11.2],[2.8,-17.5],[9.2,-18],[16.5,-16.5],[23.3,-17.4]],
}
// Sun shown by day: a midsummer morning, solar time (about 9:20 on the clock).
export const SUN = { declination: 23.4, hour: 8 }
// Compass direction and height (degrees) → unit vector [plan x, up, plan y].
export function skyDir(azimuth, height) {
  const r = Math.PI / 180, c = Math.cos(height * r)
  return [c * Math.cos((azimuth - PLACE.facing + 90) * r), Math.sin(height * r), c * Math.cos((azimuth - PLACE.facing) * r)]
}
export function sunDir({ declination, hour } = SUN) {
  const r = Math.PI / 180, lat = PLACE.latitude * r, dec = declination * r, h = (hour - 12) * 15 * r
  const up = Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h))
  const az = Math.atan2(-Math.cos(dec) * Math.sin(h), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(h))
  return skyDir(az / r, up / r)
}

// WPC cladding on the outside walls: upright ribs. Rib sizes are typical of ribbed
// panels, not of a chosen product.
export const CLADDING = { rib: 0.040, gap: 0.015, thick: 0.03, bottom: -0.08 }
export const CLADDING_OPTIONS = [
  { name: 'Teak',       color: '#a8743f' },
  { name: 'Walnut',     color: '#6a4a35' },
  { name: 'Gray',       color: '#8f8d88' },
  { name: 'Anthracite', color: '#44484b' },
]

// Skirting boards (PROPOSAL), in the color of the floor they stand on.
export const SKIRTING = { h: 0.08, t: 0.014 }

// Roof covering. Main roof: black beaver-tail tiles, two rounded tongues in one piece
// (product picture). Terrace roof only: plain black sheet metal with standing seams. Sizes are typical ones, not from a data sheet.
export const ROOFING = {
  tile:  { color: '#2c2e31', w: 0.15, course: 0.34 },    // one tongue × visible row
  sheet: { color: '#2a2c2f', w: 0.50, seam: 0.03 },       // panel width × seam height
}
