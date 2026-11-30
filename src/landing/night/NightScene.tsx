import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { setLoad } from '../../lib/loading'
import Hand from '../scene/Hand'
import { glowMaterial, shared } from '../scene/materials'
import { PaletteDriver, palette } from '../scene/palette'
import { PickDriver } from '../scene/pick'
import SceneTip from '../scene/SceneTip'
import { world } from '../scene/state'
import { bigHand, handDust, litLines, night, reel } from './state'

// The landing page's night. The star of it is the hand: the same glowing ribbon hand as before, with its rising dust, its
// lean towards the pointer and its lines that light up under the cursor. Around it:
//   - a full-screen shader: a slow violet haze, and the star streaks of the opening film
//   - the film's star dust, which gathers into a hand drawn across the whole sky and then flies into the 3D hand
//   - a camera that glides in during the film, and dives into the palm as the hero is scrolled away
// Holding (anywhere on the hero, or the hold control) lights the five lines one after another.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const k = clamp01((v - a) / (b - a))
  return k * k * (3 - 2 * k)
}

/** Where things sit in the 3D world. Desktop: the hand to the right of the headline. Phone: above it. */
const LAYOUT = {
  wide: {
    rise: 0,
    // at rest the hand stands on the left, facing in, with the headline on the right; the push-in slides it to the middle
    slide: -2.3,
    hand: { pos: [0, 0.4, 0] as [number, number, number], scale: 1.6, rot: [0.02, -0.32, 0.05] as [number, number, number] },
    cam: { pos: new THREE.Vector3(0, 0.2, 8.6), look: new THREE.Vector3(0, 0.4, 0) },
    start: { pos: new THREE.Vector3(0, 0.5, 17), look: new THREE.Vector3(0, 0.5, 0) },
    read: { pos: new THREE.Vector3(0, 0.1, 6.4), look: new THREE.Vector3(0, -0.1, 0) },
    dive: { pos: new THREE.Vector3(0, -0.3, -5.5), look: new THREE.Vector3(0, -0.3, -16) },
    pan: 0.95,
    fov: 38,
  },
  narrow: {
    rise: 0,
    slide: 0,
    hand: { pos: [0, 1.25, 0] as [number, number, number], scale: 1.15, rot: [0.02, -0.18, 0.03] as [number, number, number] },
    cam: { pos: new THREE.Vector3(0, 0.1, 9.2), look: new THREE.Vector3(0, 0.15, 0) },
    start: { pos: new THREE.Vector3(0, 1.25, 17), look: new THREE.Vector3(0, 1.25, 0) },
    read: { pos: new THREE.Vector3(0, 0.55, 5.6), look: new THREE.Vector3(0, 0.4, 0) },
    dive: { pos: new THREE.Vector3(0, 0.76, -5.5), look: new THREE.Vector3(0, 0.76, -16) },
    pan: 0,
    fov: 52,
  },
}
const layout = () => (night.narrow ? LAYOUT.narrow : LAYOUT.wide)

const SKY_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`

const SKY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform float uLight;
uniform float uLeave;
uniform float uIntro;

float hash1(float n) { return fract(sin(n) * 43758.5453123); }
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

void main() {
  vec2 px = vec2(vUv.x * uRes.x, (1.0 - vUv.y) * uRes.y);
  vec3 gold = mix(vec3(0.96, 0.80, 0.49), vec3(0.90, 0.48, 0.12), uLight);
  vec3 violet = mix(vec3(0.55, 0.42, 1.0), vec3(0.97, 0.62, 0.70), uLight);
  vec3 col = vec3(0.0);
  float alpha = 0.0;

  // a slow haze drifting through the sky
  vec2 q = px / uRes.y;
  float haze = fbm(vec3(q * 1.4, uTime * 0.01));
  float hz = smoothstep(0.5, 0.95, haze) * (0.18 - uLight * 0.1);
  col += mix(violet, vec3(0.2, 0.7, 0.75), smoothstep(0.2, 0.9, vUv.x * 0.6 + q.y * 0.4)) * hz;
  alpha += hz * 0.8;

  // the opening film's star streaks, rushing out of the middle; and again, faintly, as the camera dives into the palm
  float warp = (1.0 - smoothstep(0.16, 0.4, uIntro)) * step(uIntro, 0.999) + smoothstep(0.0, 0.5, uLeave) * 1.25;
  if (warp > 0.001) {
    vec2 w = (px - uRes * 0.5) / uRes.y;
    float ang = atan(w.y, w.x);
    float rad = length(w);
    float lanes = 260.0;
    float lane = floor((ang + 3.14159) / 6.28318 * lanes);
    float seed = hash1(lane * 12.9898);
    float speed = 0.6 + seed * 1.6;
    float head = fract(seed * 7.0 + uTime * speed * 0.55);
    float len = 0.08 + 0.34 * warp;
    float along = head * 1.2 - rad;
    float streak = smoothstep(0.0, 0.01, along) * smoothstep(len, 0.0, along);
    float thin = 1.0 - smoothstep(0.0, 0.5, abs(fract((ang + 3.14159) / 6.28318 * lanes) - 0.5) * 2.2);
    float s = streak * thin * step(0.55, seed) * smoothstep(0.02, 0.2, rad) * warp;
    col += mix(vec3(1.0), gold, clamp(seed + uLeave * 0.9, 0.0, 1.0)) * s * (1.0 + uLeave * 1.4);
    alpha += s;
    float core = exp(-rad * 9.0) * 0.3 * warp;
    col += violet * core;
    alpha += core;
  }
  alpha *= 1.0 - uLeave * 0.15;
  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
}
`

const DUST_VERT = /* glsl */ `
attribute vec2 aStart;
attribute vec2 aFlat;
attribute vec3 aLocal;
attribute float aSeed;
uniform vec2 uRes;
uniform vec3 uBig;
uniform mat4 uHand;
uniform mat4 uViewProj;
uniform float uTime;
uniform float uIntro;
uniform float uDpr;
varying float vAlpha;
varying float vGold;
void main() {
  // in from the edges, the hand-shaped constellation across the sky, then into the 3D hand
  vec2 dir = normalize(aStart + 0.0001);
  vec2 edge = uRes * 0.5 + dir * max(uRes.x, uRes.y) * (0.75 + aSeed * 0.6);
  vec2 bigPx = uBig.xy + aFlat * uBig.z + 2.0 * vec2(sin(uTime * 1.3 + aSeed * 40.0), cos(uTime * 1.1 + aSeed * 30.0));
  vec4 clip = uViewProj * uHand * vec4(aLocal, 1.0);
  vec2 ndc = clip.xy / clip.w;
  vec2 handPx = vec2((ndc.x * 0.5 + 0.5) * uRes.x, (-ndc.y * 0.5 + 0.5) * uRes.y);
  float gather = smoothstep(0.06 + aSeed * 0.16, 0.38 + aSeed * 0.12, uIntro);
  float settle = smoothstep(0.56 + aSeed * 0.1, 0.84 + aSeed * 0.06, uIntro);
  vec2 px = mix(mix(edge, bigPx, gather), handPx, settle);
  gl_Position = vec4(px.x / uRes.x * 2.0 - 1.0, 1.0 - px.y / uRes.y * 2.0, 0.0, 1.0);
  float constellation = gather * (1.0 - settle * 0.6);
  float twinkle = 0.75 + 0.25 * sin(uTime * 3.0 + aSeed * 60.0);
  gl_PointSize = (1.0 + aSeed * 1.4 + constellation * (2.0 + aSeed * 3.0)) * uDpr;
  float fadeOut = 1.0 - smoothstep(0.86, 1.0, uIntro);
  vAlpha = (0.25 + 0.45 * aSeed) * mix(0.6, 2.2 * twinkle, constellation) * fadeOut;
  vGold = step(0.55, aSeed) * gather;
}
`

const DUST_FRAG = /* glsl */ `
precision highp float;
varying float vAlpha;
varying float vGold;
uniform float uLight;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  float soft = smoothstep(0.5, 0.0, r);
  vec3 star = mix(vec3(0.95, 0.94, 1.0), vec3(0.38, 0.28, 0.6), uLight);
  vec3 gold = mix(vec3(1.0, 0.86, 0.58), vec3(0.88, 0.45, 0.1), uLight);
  gl_FragColor = vec4(mix(star, gold, vGold), clamp(vAlpha, 0.0, 1.0) * soft);
}
`

const dayTheme = () => (document.documentElement.dataset.theme === 'light' ? 1 : 0)

// one night scene is on screen at a time, so its shared values live here, outside React (like `night` itself)
const HAND_MATRIX = new THREE.Matrix4()
const VIEW_PROJ = new THREE.Matrix4()
const SKY = {
  uRes: { value: new THREE.Vector2() },
  uTime: { value: 0 },
  uLight: { value: dayTheme() },
  uLeave: { value: 0 },
  uIntro: { value: 1 },
}
const DUST = {
  uRes: SKY.uRes,
  uTime: SKY.uTime,
  uLight: SKY.uLight,
  uIntro: SKY.uIntro,
  uBig: { value: new THREE.Vector3() },
  uHand: { value: HAND_MATRIX },
  uViewProj: { value: VIEW_PROJ },
  uDpr: { value: 1 },
}
const SKY_MATERIAL = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, uniforms: SKY, transparent: true, depthWrite: false, depthTest: false })
const DUST_MATERIAL = new THREE.ShaderMaterial({ vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, uniforms: DUST, transparent: true, depthWrite: false, depthTest: false })

/** Keeps the shared shader values, the camera and the old scene's shared uniforms in step with `night`. */
function Director() {
  const gl = useThree((s) => s.gl)
  const size = useThree((s) => s.size)
  const camera = useThree((s) => s.camera)
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), drift: new THREE.Vector3() }), [])

  useEffect(() => {
    SKY.uRes.value.set(size.width, size.height)
    const b = bigHand(size.width, size.height)
    DUST.uBig.value.set(b.x, b.y, b.r)
    DUST.uDpr.value = gl.getPixelRatio()
  }, [size, gl])

  useFrame((state) => {
    const t = state.clock.elapsedTime
    SKY.uTime.value = night.reduced ? 12 : t
    SKY.uLight.value += (dayTheme() - SKY.uLight.value) * 0.12
    SKY.uLeave.value = night.leave
    SKY.uIntro.value = night.intro

    // the old scene's shared uniforms (the hand's ribbons and dust read them)
    shared.time.value = night.reduced ? 0 : t
    shared.pixelRatio.value = gl.getPixelRatio()
    shared.res.value.set(gl.domElement.width, gl.domElement.height)
    if (night.narrow) shared.safe.value.set(0, 1, 0.1, 0.5)
    else shared.safe.value.set(1, 0, 0.1, 0.62)
    const R = reel(night.p)
    shared.safeMin.value = 1 - 0.8 * smooth(0.7, 1, night.intro) * (1 - R.title)

    // the camera: glides in during the opening film, rests (drifting a little with the pointer), pushes in on the palm and
    // trucks from side to side as the lines are read (the scroll film, see reel()), then dives into the palm
    const L = layout()
    const settle = night.reduced ? 1 : smooth(0.5, 1, night.intro)
    tmp.pos.lerpVectors(L.start.pos, L.cam.pos, settle)
    tmp.look.lerpVectors(L.start.look, L.cam.look, settle)
    if (!night.reduced) {
      tmp.pos.lerp(L.read.pos, R.push)
      tmp.look.lerp(L.read.look, R.push)
      tmp.drift.set(world.pointer.x * 0.35 + Math.sin(t * 0.31) * 0.06, world.pointer.y * 0.22 + Math.cos(t * 0.27) * 0.05, 0)
      tmp.pos.addScaledVector(tmp.drift, settle * (1 - R.dive))
      tmp.pos.x += R.pan * L.pan
      tmp.look.x += R.pan * L.pan * 0.55
      const dive = Math.pow(R.dive, 1.35)
      tmp.pos.lerp(L.dive.pos, dive)
      tmp.look.lerp(L.dive.look, dive)
      // the lens opens up as the camera falls into the palm
      const cam = camera as THREE.PerspectiveCamera
      const fov = L.fov + 26 * dive
      if (Math.abs(cam.fov - fov) > 0.01) {
        cam.fov = fov
        cam.updateProjectionMatrix()
      }
    }
    camera.position.copy(tmp.pos)
    camera.lookAt(tmp.look)
    camera.updateMatrixWorld()
    VIEW_PROJ.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)

    if (!night.ready) {
      night.ready = true
      setLoad('scene', 1)
    }
  })
  return null
}

function Sky() {
  return (
    <mesh frustumCulled={false} renderOrder={-10} material={SKY_MATERIAL}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}

function Glow() {
  const mesh = useRef<THREE.Mesh>(null)
  const material = useMemo(() => glowMaterial(0.45), [])
  useEffect(() => () => material.dispose(), [material])
  const L = layout()
  useFrame(() => {
    material.uniforms.uOpacity.value = (0.46 - palette.dark * 0.12) * smooth(0.55, 1, night.intro)
    // the glow stays behind the hand as it slides from the left to the middle
    if (mesh.current) mesh.current.position.x = L.hand.pos[0] + 0.1 + L.slide * (night.reel ? 1 - smooth(0.06, 0.24, night.p) : 1)
  })
  return (
    <mesh ref={mesh} position={[L.hand.pos[0] + 0.1 + L.slide, L.hand.pos[1] + 0.25, -2.6]} material={material}>
      <planeGeometry args={[12, 12]} />
    </mesh>
  )
}

function Dust() {
  const points = useRef<THREE.Points>(null)
  const geometry = useMemo(() => {
    const n = night.narrow ? 900 : 1500
    const { flat, local } = handDust(n)
    const g = new THREE.BufferGeometry()
    const start = new Float32Array(n * 2)
    const flatA = new Float32Array(n * 2)
    const localA = new Float32Array(n * 3)
    const seed = new Float32Array(n)
    let s = 20261130
    const rand = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2
      start[i * 2] = Math.cos(a)
      start[i * 2 + 1] = Math.sin(a)
      flatA[i * 2] = flat[i][0]
      flatA[i * 2 + 1] = flat[i][1]
      localA.set(local[i], i * 3)
      seed[i] = rand()
    }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aStart', new THREE.BufferAttribute(start, 2))
    g.setAttribute('aFlat', new THREE.BufferAttribute(flatA, 2))
    g.setAttribute('aLocal', new THREE.BufferAttribute(localA, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  // the dust is only part of the film: once the hand is whole it goes
  useFrame(() => {
    if (points.current) points.current.visible = night.intro < 0.999
  })
  return <points ref={points} geometry={geometry} frustumCulled={false} renderOrder={10} material={DUST_MATERIAL} />
}

/** each line is named at the end that sits nearest the edge of the palm, so the five names spread around the hand */
const LABEL_END = { heart: 'first', head: 'first', life: 'last', fate: 'first', sun: 'last' } as const

function HeroHand() {
  const L = layout()
  // the hand draws itself in as the film's dust arrives; without a film it draws itself when the page opens
  const clock = useMemo(() => ({ start: night.intro < 1 ? -1 : 0 }), [])
  const progress = useMemo(
    () => () => {
      if (night.reduced) return 1
      if (night.intro < 1) return smooth(0.6, 0.97, night.intro)
      if (clock.start === -1) return 1
      if (clock.start === 0) clock.start = performance.now()
      return Math.min(1, (performance.now() - clock.start) / 2600)
    },
    [clock],
  )
  // a line is lit by holding, and by the scroll film (whichever is stronger)
  const lit = useMemo(
    () => () => {
      const held = litLines(night.hold)
      const film = reel(night.p).lit
      const out: Record<string, number> = {}
      for (const id in held) out[id] = Math.max(held[id], night.p > 0 ? film[id] : 0)
      return out
    },
    [],
  )
  const ends = useMemo(
    () => (e: Record<string, { x: number; y: number; z: number }>) => {
      night.ends = e
    },
    [],
  )
  // the hand turns slowly about its own middle while the lines are read
  const wrap = useRef<THREE.Group>(null)
  useFrame((_, dtRaw) => {
    if (!wrap.current) return
    // the palm rises into the reading pose as the camera pushes in
    const lift = smooth(0.06, 0.24, night.p)
    wrap.current.position.y = L.hand.pos[1] + L.rise * (night.reel ? 1 - lift : 0)
    wrap.current.position.x = L.hand.pos[0] + L.slide * (night.reel ? 1 - lift : 1)
    if (night.reduced) return
    // at rest the hand breathes, like the idle pose of a title screen
    const idle = 1 - smooth(0, 0.1, night.p)
    const t = performance.now() / 1000
    wrap.current.position.y += Math.sin(t * 0.7) * 0.06 * idle
    const k = 1 - Math.exp(-6 * Math.min(dtRaw, 0.1))
    wrap.current.rotation.y += (reel(night.p).turn + (L.slide ? 0.62 * (1 - lift) : 0) - wrap.current.rotation.y) * k
  })
  return (
    <group ref={wrap} position={L.hand.pos}>
      <Hand
        position={[0, 0, 0]}
        rotation={L.hand.rot}
        scale={L.hand.scale}
        particles={night.narrow ? 900 : 2400}
        follow={1}
        float={1}
        fog={[40, 90]}
        progress={progress}
        interactive
        lit={lit}
        matrixOut={HAND_MATRIX}
        endsOut={ends}
        endAt={LABEL_END}
        restDim={0.2}
      />
    </group>
  )
}

/** Puts the old scene's shared state where the hand expects it: no film of its own, let in, and the same pointer. */
function WorldBridge() {
  useEffect(() => {
    world.film.on = false
    world.entered = true
    world.reduced = night.reduced
    world.narrow = night.narrow
  }, [])
  return null
}

/** The fixed night behind the hero. It stops drawing once the hero has left the screen. */
export default function NightScene({ paused }: { paused: boolean }) {
  return (
    <>
      <div className="night-canvas pointer-events-none fixed inset-0 z-0" aria-hidden="true">
        <Canvas
          dpr={[1, 1.75]}
          gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
          camera={{ fov: layout().fov, near: 0.1, far: 220, position: [0, 0.2, 8.6] }}
          frameloop={paused ? 'never' : 'always'}
          onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
        >
          <WorldBridge />
          <PaletteDriver />
          <PickDriver />
          <Director />
          <Sky />
          <Glow />
          <HeroHand />
          <Dust />
        </Canvas>
      </div>
      <SceneTip />
    </>
  )
}
