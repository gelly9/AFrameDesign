import * as THREE from 'three'
import { FLOOR_TILE } from './cabinData.js'

const COLS = 4, ROWS = 2   // tiles in one repeat of the texture
const cache = {}

// Small seeded generator, so the pattern is the same on every load.
function rng(seed) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Stone-look tile texture, drawn to scale. The floor geometry's UVs are in
// meters, so one repeat covers COLS × ROWS tiles of FLOOR_TILE.w × FLOOR_TILE.l.
export function floorTexture(option) {
  if (cache[option.id]) return cache[option.id]
  const { w, l, joint } = FLOOR_TILE
  const S = 2048
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const g = canvas.getContext('2d')
  const tw = S / COLS, tl = S / ROWS
  const jx = Math.max(4, (joint / w) * tw), jy = Math.max(4, (joint / l) * tl)
  const rand = rng(7)
  g.fillStyle = option.grout
  g.fillRect(0, 0, S, S)
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
    const x = c * tw + jx / 2, y = r * tl + jy / 2, W = tw - jx, H = tl - jy
    g.save()
    g.beginPath(); g.rect(x, y, W, H); g.clip()
    g.fillStyle = option.color
    g.fillRect(x, y, W, H)
    // slight shade difference from tile to tile
    g.fillStyle = rand() < 0.5 ? '#000' : '#fff'
    g.globalAlpha = rand() * 0.045
    g.fillRect(x, y, W, H)
    // soft clouds
    for (let i = 0; i < 26; i++) {
      const px = x + rand() * W, py = y + rand() * H, R = 40 + rand() * 170
      const tone = rand() < 0.5 ? '0,0,0' : '255,255,255'
      const grad = g.createRadialGradient(px, py, 0, px, py, R)
      grad.addColorStop(0, `rgba(${tone},0.022)`)
      grad.addColorStop(1, `rgba(${tone},0)`)
      g.globalAlpha = 1
      g.fillStyle = grad
      g.fillRect(x, y, W, H)
    }
    // fine grain
    for (let i = 0; i < 1400; i++) {
      g.globalAlpha = 0.03 + rand() * 0.05
      g.fillStyle = rand() < 0.5 ? '#000' : '#fff'
      g.fillRect(x + rand() * W, y + rand() * H, 1 + rand() * 2, 1 + rand() * 2)
    }
    g.restore()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / (COLS * w), 1 / (ROWS * l))
  tex.anisotropy = 8
  return (cache[option.id] = tex)
}

// Plank texture (parquet, bed platform), drawn to scale, planks running along y (toward the
// glazing) with staggered end joints. One repeat is 8 planks × 2 plank lengths.
export function parquetTexture(p) {
  if (cache[p.color]) return cache[p.color]
  const N = 8, W = 1024, H = 2048
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d')
  const rand = rng(21)
  const pw = W / N, pl = H / 2
  const base = new THREE.Color(p.color)
  const starts = [0, 0.38, 0.72, 0.18, 0.55, 0.88, 0.3, 0.64]
  for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {
    const tone = base.clone().offsetHSL((rand() - 0.5) * 0.012, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.075)
    const grain = Array.from({ length: 26 }, () => ({
      x: rand() * pw, w: 0.6 + rand() * 1.8, a: 0.05 + rand() * 0.11, s: rand() * 6, d: rand() < 0.7,
    }))
    const y0 = (starts[i] + k) * pl
    for (const y of [y0, y0 - H]) {              // draw twice so it wraps
      if (y > H || y + pl < 0) continue
      g.save()
      g.beginPath(); g.rect(i * pw, y, pw, pl); g.clip()
      g.fillStyle = `#${tone.getHexString()}`
      g.fillRect(i * pw, y, pw, pl)
      for (const l of grain) {
        g.strokeStyle = l.d ? `rgba(40,20,8,${l.a})` : `rgba(255,225,185,${l.a})`
        g.lineWidth = l.w
        g.beginPath()
        for (let t = 0; t <= pl; t += 32) g.lineTo(i * pw + l.x + Math.sin(t / 170 + l.s) * 3, y + t)
        g.stroke()
      }
      // beveled joints
      g.fillStyle = p.joint
      g.fillRect(i * pw, y, 1.6, pl)
      g.fillRect(i * pw, y, pw, 1.6)
      g.restore()
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / (N * p.w), 1 / (2 * p.l))
  tex.anisotropy = 8
  return (cache[p.color] = tex)
}

// Ribbed WPC panel, drawn to scale with upright ribs. One repeat is 4 ribs × 2 m.
export function claddingTexture(color, { rib, gap }) {
  const key = `wpc${color}`
  if (cache[key]) return cache[key]
  const N = 4, W = 512, H = 1024, pitch = W / N, rw = pitch * rib / (rib + gap)
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d')
  const rand = rng(33)
  const base = new THREE.Color(color)
  g.fillStyle = `#${base.clone().multiplyScalar(0.22).getHexString()}`       // shaded grooves
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < N; i++) {
    const x = i * pitch + (pitch - rw) / 2
    g.fillStyle = `#${base.clone().offsetHSL(0, 0, (rand() - 0.5) * 0.035).getHexString()}`
    g.fillRect(x, 0, rw, H)
    for (let k = 0; k < 22; k++) {                                            // embossed grain
      g.fillStyle = rand() < 0.65 ? `rgba(0,0,0,${0.04 + rand() * 0.08})` : `rgba(255,255,255,${0.03 + rand() * 0.06})`
      g.fillRect(x + rand() * (rw - 2), 0, 0.8 + rand() * 1.8, H)
    }
    g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(x, 0, 4, H)
    g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + rw - 5, 0, 5, H)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / (N * (rib + gap)), 1 / 2)
  tex.anisotropy = 16
  return (cache[key] = tex)
}

// Beaver-tail roof tiles: rounded lower ends, the row below showing between them. One
// repeat is 8 tongues wide and 4 rows long, every other row shifted by half a tongue, eave
// side at the bottom. The caller's UVs are in meters across and in rows down the slope.
export function beaverTailTexture(t) {
  if (cache.beaver) return cache.beaver
  const N = 8, ROWS = 4
  const W = 1024, H = 512
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H * ROWS
  const g = canvas.getContext('2d'), p = W / N, rand = rng(5)
  const base = new THREE.Color(t.color), round = H * 0.17
  g.fillStyle = `#${base.clone().multiplyScalar(0.3).getHexString()}`     // in the shade of the tile above
  g.fillRect(0, 0, W, H * ROWS)
  for (let row = 0; row < ROWS; row++) {
  g.save(); g.translate(0, row * H)
  const tones = Array.from({ length: N }, () => 0.78 + rand() * 0.5)
  for (let i = -1; i < N; i++) {
    const x = (i + (row % 2) / 2) * p + 2, w = p - 4, y = H - 6 - round
    g.beginPath()
    g.moveTo(x, 0); g.lineTo(x, y)
    g.bezierCurveTo(x + w * 0.08, y + round * 1.3, x + w * 0.92, y + round * 1.3, x + w, y)
    g.lineTo(x + w, 0); g.closePath()
    g.fillStyle = `#${base.clone().multiplyScalar(tones[(i + N) % N]).getHexString()}`
    g.fill()
    g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 4; g.stroke()   // edge catching the light
  }
  const shade = g.createLinearGradient(0, 0, 0, H * 0.12)
  shade.addColorStop(0, 'rgba(0,0,0,0.6)'); shade.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = shade; g.fillRect(0, 0, W, H * 0.12)
  g.restore()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / (N * t.w), 1 / ROWS)
  tex.anisotropy = 16
  return (cache.beaver = tex)
}

// Pearl stucco: pale clouds worked over each other with a trowel. One repeat is 3.4 m,
// wider than the wall, so it never shows twice.
export function stuccoTexture(c) {
  if (cache.stucco) return cache.stucco
  const S = 2048
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = S
  const g = canvas.getContext('2d'), rand = rng(11)
  const rgb = hex => { const n = parseInt(hex.slice(1), 16); return `${n >> 16},${(n >> 8) & 255},${n & 255}` }
  const dark = rgb(c.dark), light = rgb(c.light)
  g.fillStyle = c.color
  g.fillRect(0, 0, S, S)
  const patch = (R, squash, tone, alpha) => {
    g.save()
    g.translate(rand() * S, rand() * S); g.rotate((rand() - 0.5) * 1.6); g.scale(1, squash)
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, R)
    grad.addColorStop(0, `rgba(${tone},${alpha})`); grad.addColorStop(0.55, `rgba(${tone},${alpha * 0.6})`); grad.addColorStop(1, `rgba(${tone},0)`)
    g.fillStyle = grad
    g.fillRect(-R, -R, 2 * R, 2 * R)
    g.restore()
  }
  for (let i = 0; i < 70; i++) patch(250 + rand() * 450, 0.4 + rand() * 0.4, rand() < 0.5 ? dark : light, 0.22)
  for (let i = 0; i < 420; i++) patch(40 + rand() * 150, 0.2 + rand() * 0.5, rand() < 0.5 ? dark : light, 0.13)
  // trowel marks: short soft arcs, a light edge beside a dark one
  g.lineCap = 'round'
  for (let i = 0; i < 260; i++) {
    const x = rand() * S, y = rand() * S, R = 60 + rand() * 260, a = rand() * 6.3, b = a + 0.15 + rand() * 0.5
    for (const [tone, d] of [[light, 0], [dark, 2.5]]) {
      g.strokeStyle = `rgba(${tone},${0.10 + rand() * 0.16})`
      g.lineWidth = 1 + rand() * 2.5
      g.beginPath(); g.arc(x, y + d, R, a, b); g.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / 3.4, 1 / 3.4)
  tex.anisotropy = 8
  return (cache.stucco = tex)
}

// Solid oak, grain running up the texture. One repeat is 0.6 m across × 1.2 m along.
export function oakTexture(color) {
  const key = `oak${color}`
  if (cache[key]) return cache[key]
  const W = 1024, H = 2048
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d'), rand = rng(17)
  g.fillStyle = color
  g.fillRect(0, 0, W, H)
  const line = (x, amp, phase, width, style) => {        // waves close on themselves, so it tiles
    g.strokeStyle = style; g.lineWidth = width
    g.beginPath()
    for (let y = 0; y <= H; y += 32) g.lineTo(x + Math.sin(y / H * 2 * Math.PI + phase) * amp + Math.sin(y / H * 6 * Math.PI + phase * 2) * amp * 0.3, y)
    g.stroke()
  }
  for (let i = 0; i < 16; i++) line(rand() * W, 14, rand() * 6, 30 + rand() * 60, rand() < 0.5 ? 'rgba(50,25,8,0.07)' : 'rgba(255,220,170,0.07)')
  for (let i = 0; i < 150; i++) line(rand() * W, 10, 1 + rand() * 0.8, 0.8 + rand() * 2.6, rand() < 0.75 ? `rgba(45,22,8,${0.10 + rand() * 0.18})` : `rgba(255,225,180,${0.06 + rand() * 0.10})`)
  for (let i = 0; i < 2600; i++) {                       // pores
    g.fillStyle = `rgba(35,16,5,${0.12 + rand() * 0.2})`
    g.fillRect(rand() * W, rand() * H, 1.2, 10 + rand() * 34)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / 0.6, 1 / 1.2)
  tex.anisotropy = 8
  return (cache[key] = tex)
}

// Sawn pine: soft growth lines that bend round the knots. One repeat is 0.6 m across × 2.4 m along.
export function pineTexture(color) {
  const key = `pine${color}`
  if (cache[key]) return cache[key]
  const W = 512, H = 2048
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const g = canvas.getContext('2d'), rand = rng(29)
  g.fillStyle = color
  g.fillRect(0, 0, W, H)
  const wrap = (d, n) => d - Math.round(d / n) * n
  const knots = Array.from({ length: 9 }, (_, i) => ({ x: (i * 0.381 % 1) * W, y: (i + 0.2 + rand() * 0.6) / 9 * H, r: 5 + rand() * 7 }))
  const line = (x0, amp, phase, width, style) => {
    g.strokeStyle = style; g.lineWidth = width
    for (const shift of [-W, 0, W]) {
      g.beginPath()
      for (let y = 0; y <= H; y += 8) {
        let x = x0 + Math.sin(y / H * 2 * Math.PI + phase) * amp + Math.sin(y / H * 8 * Math.PI + phase * 3) * amp * 0.25
        for (const k of knots) {
          const dx = wrap(x - k.x, W), dy = wrap(y - k.y, H)
          if (Math.abs(dy) < k.r * 9) x += Math.sign(dx || 1) * k.r * 1.25 * Math.exp(-Math.abs(dx) / (k.r * 2.2) - (dy / (k.r * 2.8)) ** 2)
        }
        g.lineTo(x + shift, y)
      }
      g.stroke()
    }
  }
  for (let i = 0; i < 9; i++) line(rand() * W, 12, rand() * 6, 30 + rand() * 50, rand() < 0.5 ? 'rgba(90,40,8,0.07)' : 'rgba(255,225,170,0.09)')
  for (let x = 0; x < W; x += 5 + rand() * 9) line(x, 9, 1 + Math.sin(x / W * 2 * Math.PI) * 0.5, 0.8 + rand() * 1.8, `rgba(112,62,14,${0.12 + rand() * 0.20})`)
  for (const k of knots) for (const dx of [-W, 0, W]) for (const dy of [-H, 0, H]) {
    const x = k.x + dx, y = k.y + dy, c = g.createRadialGradient(x, y, 0, x, y, k.r)
    c.addColorStop(0, 'rgba(58,26,8,0.85)'); c.addColorStop(0.6, 'rgba(84,40,13,0.75)')
    c.addColorStop(0.85, 'rgba(50,22,7,0.7)'); c.addColorStop(1, 'rgba(70,32,10,0)')
    g.fillStyle = c
    g.beginPath(); g.ellipse(x, y, k.r * 0.9, k.r * 1.15, 0, 0, 7); g.fill()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / 0.6, 1 / 2.4)
  tex.anisotropy = 8
  return (cache[key] = tex)
}

// Woven upholstery, in shades of white to go over any color: fine threads. One repeat is 0.4 × 0.4 m. Serves as its own relief (bump map).
export function weaveTexture() {
  if (cache.weave) return cache.weave
  const S = 1024, T = 128, canvas = document.createElement('canvas')      // T threads each way
  canvas.width = canvas.height = S
  const g = canvas.getContext('2d'), rand = rng(41), p = S / T
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, S, S)
  const warp = Array.from({ length: T }, () => rand()), weft = Array.from({ length: T }, () => rand())
  for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) {
    const over = (i + j) % 2, v = Math.round(206 + (over ? warp[i] : weft[j]) * 34 + rand() * 15)
    g.fillStyle = `rgb(${v},${v},${v})`
    over ? g.fillRect(i * p + 1, j * p - 1, p - 2, p + 2) : g.fillRect(i * p - 1, j * p + 1, p + 2, p - 2)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(1 / 0.4, 1 / 0.4)
  tex.anisotropy = 8
  return (cache.weave = tex)
}

// Meadow grass. One repeat is 6 × 6 m.
export function grassTexture() {
  if (cache.grass) return cache.grass
  const N = 1024, canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const g = canvas.getContext('2d'), rand = rng(23)
  g.fillStyle = '#66793f'
  g.fillRect(0, 0, N, N)
  const wrapped = (x, y, r, draw) => {                     // repeat what crosses an edge
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N])
      if (x + dx > -r && x + dx < N + r && y + dy > -r && y + dy < N + r) draw(x + dx, y + dy)
  }
  for (let i = 0; i < 70; i++) {
    const r = 60 + rand() * 120, tone = rand() < 0.5 ? '50,66,26' : '150,150,80', a = 0.05 + rand() * 0.07
    wrapped(rand() * N, rand() * N, r, (x, y) => {
      const f = g.createRadialGradient(x, y, 0, x, y, r)
      f.addColorStop(0, `rgba(${tone},${a})`); f.addColorStop(1, `rgba(${tone},0)`)
      g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r)
    })
  }
  for (let i = 0; i < 26000; i++) {
    const l = 5 + rand() * 9, dx = (rand() - 0.5) * 7, k = rand()
    g.strokeStyle = k < 0.5 ? `rgba(48,66,24,${0.15 + rand() * 0.3})` : `rgba(158,170,92,${0.10 + rand() * 0.25})`
    g.lineWidth = 0.8 + rand()
    const x = rand() * N, y = rand() * N
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y - l); g.stroke()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 8
  return (cache.grass = tex)
}

// Light gravel. One repeat is 2 × 2 m.
export function gravelTexture() {
  if (cache.gravel) return cache.gravel
  const N = 512, canvas = document.createElement('canvas')
  canvas.width = canvas.height = N
  const g = canvas.getContext('2d'), rand = rng(31)
  g.fillStyle = '#918b82'
  g.fillRect(0, 0, N, N)
  for (let i = 0; i < 9000; i++) {
    const v = 95 + rand() * 105, x = rand() * N, y = rand() * N, r = 1 + rand() * 2.6
    g.fillStyle = `rgba(${v | 0},${v * 0.96 | 0},${v * 0.89 | 0},0.75)`
    g.beginPath(); g.ellipse(x, y, r, r * (0.6 + rand() * 0.4), rand() * 3, 0, 7); g.fill()
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(0.5, 0.5)
  tex.anisotropy = 8
  return (cache.gravel = tex)
}
