import { useEffect } from 'react'
import { invalidate } from '@react-three/fiber'

// The picture is only drawn when something changes (frameloop="demand"): props and the
// camera controls see to that themselves, whatever moves by itself calls invalidate().
// Shadows are kept still longer than that. What alters them says so here; StillShadows
// (Cabin3D.jsx) listens.
const listeners = new Set()
export function onShadowsChanged(f) {
  listeners.add(f)
  return () => listeners.delete(f)
}

// Redraw the shadows after each of these delays (ms).
export function shadowsChanged(...after) {
  listeners.forEach(f => (after.length ? after : [0]).forEach(f))
  invalidate()
}

// For parts that can be opened or turned: pass what they depend on.
export function useShadowsOf(state) {
  useEffect(() => { shadowsChanged() }, [state])
}
