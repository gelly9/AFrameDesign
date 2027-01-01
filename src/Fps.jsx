import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'

// Frame rate in the corner: <FpsCounter> inside the canvas counts, <FpsLabel> beside it
// shows. Nothing is drawn while nothing moves (redraw.js), and the counter does not
// cause drawing either: then it says "idle".
const label = { current: null }
const show = text => { if (label.current) label.current.textContent = text }

export function FpsCounter() {
  const run = useRef({ from: 0, last: 0, n: 0 }), idle = useRef()
  useEffect(() => () => clearTimeout(idle.current), [])
  useFrame(() => {
    const r = run.current, now = performance.now()
    clearTimeout(idle.current)
    idle.current = setTimeout(() => show('idle'), 600)
    if (now - r.last > 500) { r.from = now; r.n = 0 } else r.n++        // moving again after a rest
    r.last = now
    if (now - r.from < 400) return
    show(`${Math.round(r.n * 1000 / (now - r.from))} fps`)
    r.from = now; r.n = 0
  })
  return null
}

export function FpsLabel() {
  return (
    <div ref={label} style={{
      position: 'absolute', bottom: 24, right: 16, minWidth: 48, textAlign: 'center', pointerEvents: 'none',
      background: 'rgba(0,0,0,0.45)', color: '#cbd5e1', padding: '5px 10px', borderRadius: 6,
      fontFamily: 'system-ui, sans-serif', fontSize: 12, fontWeight: 600, fontVariantNumeric: 'tabular-nums',
    }}>idle</div>
  )
}
