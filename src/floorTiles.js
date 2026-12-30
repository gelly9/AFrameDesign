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
