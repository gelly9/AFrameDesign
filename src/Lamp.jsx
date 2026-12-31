// Lamps shining all round (Lamp) or in a cone (Spot) whose light stops at walls, floors and furniture. Their shadows
// are only redrawn when asked (StillShadows in Cabin3D.jsx), as nothing moves by itself.
// Phones do without them. Not in the scene at all when off, i.e. by day.
export const PHONE = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches

const SHADOW = {
  castShadow: !PHONE, 'shadow-autoUpdate': false, 'shadow-needsUpdate': true, 'shadow-mapSize-width': 512, 'shadow-mapSize-height': 512,
  'shadow-camera-near': 0.04, 'shadow-normalBias': 0.02, 'shadow-radius': 3,
}

export default function Lamp({ on, ...props }) {
  return on && <pointLight decay={2} {...SHADOW} {...props} />
}

export function Spot({ on, ...props }) {
  return on && <spotLight decay={2} {...SHADOW} {...props} />
}
