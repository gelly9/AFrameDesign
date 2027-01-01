import { useEffect, useMemo, useRef } from 'react'
import { invalidate, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { BATH, W_BOTTOM, H_LEFT, UP_FLOOR } from './cabinData.js'
import { onShadowsChanged } from './redraw'

// Window glass: almost clear seen head on, a mirror seen at a slant. It reflects a plain
// sky and meadow, or the brightness of the room where the reflection points into the
// house. Cheap: no lights, no extra drawing. The colors follow day and night (Surroundings).
export const GLASS_LIGHT = {
  top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
  ground: { value: new THREE.Color() }, room: { value: new THREE.Color() },
}
const pane = (color, opacity) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: { ...GLASS_LIGHT, tint: { value: new THREE.Color(color) }, tintA: { value: opacity } },
  vertexShader: `varying vec3 vAt, vN;
void main() {
  vec4 at = modelMatrix * vec4( position, 1.0 );
  vAt = at.xyz; vN = mat3( modelMatrix ) * normal;
  gl_Position = projectionMatrix * viewMatrix * at;
}`,
  fragmentShader: `varying vec3 vAt, vN;
uniform vec3 top, horizon, ground, room, tint; uniform float tintA;
void main() {
  vec3 look = normalize( vAt - cameraPosition ), n = normalize( vN ), r = reflect( look, n );
  vec3 to = abs( vAt + r * 0.5 );
  float indoors = step( to.x, ${(W_BOTTOM / 2).toFixed(2)} ) * step( to.z, ${(H_LEFT / 2).toFixed(2)} );
  vec3 sky = mix( horizon, top, smoothstep( 0.0, 0.7, r.y ) );
  vec3 seen = mix( mix( ground, sky, smoothstep( -0.02, 0.04, r.y ) ), room, indoors );
  float f = 0.07 + 0.80 * pow( 1.0 - abs( dot( look, n ) ), 4.0 );        // two sheets reflect more than one
  float a = 1.0 - ( 1.0 - f ) * ( 1.0 - tintA );
  gl_FragColor = vec4( ( seen * f + tint * tintA * ( 1.0 - f ) ) / a, a );
  #include <colorspace_fragment>
}`,
})
export const GLASS = pane('#a9bcc6', 0.03), tintedGlass = opacity => (tinted[opacity] ??= pane('#1b2023', opacity))
const tinted = {}

// The bathroom mirror. Instead of drawing the room twice in every picture, the room is
// photographed all round once (again when something in it changed) and looked up as if
// painted on its walls. Shows what is named "mirrored": the ground floor, land and sky.
const LAYER = 1
const aside = new THREE.WebGLRenderTarget(1, 1)

// Drawing into a picture takes shaders of its own. Has them built ahead for the lamps now
// in the scene, or the first look into the mirror would stall.
export function mirrorReady(gl, scene, camera) {
  gl.setRenderTarget(aside)
  const visit = o => o.name === 'mirrored' ? gl.compile(o, camera, scene) : o.children.forEach(visit)
  visit(scene)
  gl.setRenderTarget(null)
}

export function Mirror({ r, night, tile, ...props }) {
  const gl = useThree(s => s.gl), scene = useThree(s => s.scene)
  const mesh = useRef(), stale = useRef(true)
  const { target, eye, material } = useMemo(() => {
    const target = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    const eye = new THREE.CubeCamera(0.05, 40000, target)
    eye.children.forEach(c => c.layers.set(LAYER))
    const min = new THREE.Vector3(BATH.x1 - W_BOTTOM / 2, 0, BATH.y1 - H_LEFT / 2), max = new THREE.Vector3(BATH.x2 - W_BOTTOM / 2, 2.5, BATH.y2 - H_LEFT / 2)
    const material = new THREE.ShaderMaterial({
      uniforms: { room: { value: target.texture }, min: { value: min }, max: { value: max }, eye: { value: new THREE.Vector3() }, ready: { value: 0 } },
      vertexShader: `varying vec3 vAt, vN;
void main() { vec4 at = modelMatrix * vec4( position, 1.0 ); vAt = at.xyz; vN = mat3( modelMatrix ) * normal; gl_Position = projectionMatrix * viewMatrix * at; }`,
      fragmentShader: `varying vec3 vAt, vN; uniform samplerCube room; uniform vec3 min, max, eye; uniform float ready;
void main() {
  vec3 r = reflect( normalize( vAt - cameraPosition ), normalize( vN ) );
  vec3 wall = ( mix( min, max, step( 0.0, r ) ) - vAt ) / r;
  vec3 hit = vAt + r * ( wall.x < wall.y ? ( wall.x < wall.z ? wall.x : wall.z ) : ( wall.y < wall.z ? wall.y : wall.z ) );
  gl_FragColor = vec4( mix( vec3( 0.35, 0.40, 0.42 ), textureCube( room, hit - eye ).rgb * 0.94, ready ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    })
    return { target, eye, material }
  }, [])
  useEffect(() => { stale.current = true }, [night, tile])
  useEffect(() => onShadowsChanged(() => { stale.current = true }), [])
  useEffect(() => () => { target.dispose(); material.dispose() }, [target, material])
  useFrame(({ camera }) => {
    // only once somebody can look into it: inside, on the ground floor, at the back of the house
    const at = camera.position
    if (!stale.current || Math.abs(at.x) > W_BOTTOM / 2 || at.z > BATH.y2 - H_LEFT / 2 + 0.4 || at.z < -H_LEFT / 2 || at.y > UP_FLOOR) return
    if (gl.info.programs.some(p => !p.isReady())) return invalidate()          // still being built
    stale.current = false
    scene.traverse(o => { if (o.isLight) o.layers.enable(LAYER); if (o.name === 'mirrored') o.traverse(c => c.layers.enable(LAYER)) })
    mesh.current.getWorldPosition(eye.position)
    eye.position.z -= 0.55
    material.uniforms.eye.value.copy(eye.position)
    mesh.current.visible = false
    eye.update(gl, scene)
    mesh.current.visible = true
    material.uniforms.ready.value = 1
  })
  return <mesh ref={mesh} material={material} {...props}><circleGeometry args={[r, 56]} /></mesh>
}
