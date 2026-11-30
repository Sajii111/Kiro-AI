import { getStroke, HAND_CENTRE, handDepth, sampleSpline, type LineId, type P2 } from '../../lib/handGeometry'

/**
 * Shared, mutable state for the landing page's night scene. The WebGL scene and the DOM layers both read it every frame,
 * so nothing here goes through React (no re-render per frame).
 */
export const night = {
  /** 0..1: how far the palm has been read by holding (eased towards holdTarget every frame) */
  hold: 0,
  /** 0 or 1: the visitor is holding (or a click asked for a full read) */
  holdTarget: 0,
  /** pointer, -1..1 on both axes (y up), mouse only */
  pointer: { x: 0, y: 0 },
  /** 0..1: how far the pinned hero film has played (the scroll bar is its play-head); see reel() */
  p: 0,
  /** 0..1: how far the camera has dived into the palm (the last act of the film, from reel()) */
  leave: 0,
  reduced: false,
  narrow: false,
  /** the pinned hero film runs (WebGL is there and the visitor has not asked for reduced motion) */
  reel: false,
  /**
   * 0..1: the opening film. 0 is the first frame (stars rushing past), about 0.5 the hand drawn across the whole sky as a
   * constellation, and 1 the ordinary hero view (the stars have become the 3D hand). Without a film it is 1.
   */
  intro: 1,
  /** the scene has drawn its first frame (the preloader counts this as loaded) */
  ready: false,
  /** where each palm line ends on the screen (CSS px), by line id; the line names are set there while the palm is read */
  ends: {} as Record<string, { x: number; y: number; z: number }>,
}

/** The five principal lines, in the order they are read. */
export const READ_ORDER: LineId[] = ['life', 'heart', 'head', 'fate', 'sun']

/** How lit each line is while the palm is read: one after another, in READ_ORDER. */
export function litLines(hold: number): Record<string, number> {
  const out: Record<string, number> = {}
  READ_ORDER.forEach((id, i) => {
    const k = Math.min(1, Math.max(0, (hold - i * 0.12) / 0.4))
    out[id] = k * k * (3 - 2 * k)
  })
  return out
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const sm = (a: number, b: number, v: number) => {
  const k = clamp01((v - a) / (b - a))
  return k * k * (3 - 2 * k)
}

/**
 * The hero as a film. The hero is pinned for several screens and the scroll position p (0..1) is the play-head:
 *   0.00-0.07  the buttons and the hold control let go
 *   0.02-0.20  the headline flies past the camera
 *   0.10-0.28  the camera pushes in on the palm
 *   0.26-0.86  the five lines ignite one after another, each with its big name; the camera trucks to the far side each time
 *   0.88-1.00  the camera dives into the palm: the lines become rivers of light, then the dark
 * Everything that moves with the film (the 3D scene and the DOM captions) reads this one function, so they never drift apart.
 */
export const REEL_SPAN = [0.26, 0.86] as const
/** the side each line's caption sits on; the camera trucks the other way, so the hand sits opposite its caption */
export const CAPTION_SIDE = [-1, 1, -1, 1, -1] as const

export type Beats = {
  title: number
  ui: number
  push: number
  turn: number
  pan: number
  lit: Record<string, number>
  caps: number[]
  /** each caption's vertical offset in px: it rises in from below and leaves upward, whatever the scroll direction */
  capY: number[]
  bar: number[]
  readOn: number
  dive: number
}

let lastP = NaN
let last: Beats | null = null

/** The beats at scroll position p. The last answer is kept: the scene and the DOM both ask every frame. */
export function reel(p: number): Beats {
  if (p === lastP && last) return last
  lastP = p
  last = compute(p)
  return last
}

function compute(p: number): Beats {
  const [a, b] = REEL_SPAN
  const w = (b - a) / READ_ORDER.length
  const dive = sm(0.88, 1, p)
  const burn = sm(0.86, 0.95, p)
  const lit: Record<string, number> = {}
  const caps: number[] = []
  const capY: number[] = []
  const bar: number[] = []
  READ_ORDER.forEach((id, i) => {
    const s = a + i * w
    const e = s + w
    const ignite = sm(s, s + 0.4 * w, p)
    const after = p > e ? 1 - 0.55 * sm(e, e + 0.5 * w, p) : 1
    const l = ignite * after
    lit[id] = l + (1 - l) * burn
    const inK = sm(s + 0.03 * w, s + 0.22 * w, p)
    const outK = sm(e - 0.22 * w, e - 0.02 * w, p)
    caps.push(inK * (1 - outK))
    capY.push((1 - inK) * 30 - outK * 30)
    bar.push(clamp01((p - s) / w))
  })
  // the camera trucks to the side opposite the caption that is up, gliding between sides as the next line comes in
  let pan = CAPTION_SIDE[0]
  for (let i = 1; i < CAPTION_SIDE.length; i++) pan += (CAPTION_SIDE[i] - CAPTION_SIDE[i - 1]) * sm(a + i * w - 0.3 * w, a + i * w + 0.2 * w, p)
  pan *= sm(0.2, 0.28, p) * (1 - sm(0.84, 0.9, p))
  return {
    title: sm(0.02, 0.2, p),
    ui: sm(0, 0.07, p),
    push: sm(0.1, 0.26, p),
    turn: (-0.3 + 0.6 * sm(a, b, p)) * sm(0.1, 0.26, p),
    pan,
    lit,
    caps,
    capY,
    bar,
    readOn: sm(0.18, 0.26, p) * (1 - sm(0.86, 0.9, p)),
    dive,
  }
}

/** Where the hand is drawn as a constellation during the opening film: the middle of the window, nearly its full height. */
export function bigHand(w: number, h: number) {
  return { x: w * 0.5, y: h * 0.53, r: (Math.min(h, w * 1.3) * 0.84) / 3.1 }
}

/** Hand space (y up) to the film constellation's flat units (y down), the middle of the palm at 0, 0. */
const HAND_SCALE = 1.25
const PALM_MIDDLE: P2 = [0.02, 0.62]
function handToFlat([x, y]: P2): P2 {
  return [(x - PALM_MIDDLE[0]) * HAND_SCALE, -(y - PALM_MIDDLE[1]) * HAND_SCALE]
}

/** A point of the drawing in the 3D hand's own space (the same mapping as landing/scene/Hand.tsx). */
function handLocal([x, y]: P2): [number, number, number] {
  return [x - HAND_CENTRE.x, y - HAND_CENTRE.y, handDepth(x, y)]
}

/**
 * Points along the outline and the five lines of the whole hand, for the star dust: the same points twice over, once as the
 * flat constellation of the film and once in the 3D hand's own space, so the dust can fly from one to the other.
 */
export function handDust(n: number): { flat: P2[]; local: [number, number, number][] } {
  const strokes = [getStroke('outline'), ...READ_ORDER.map((id) => getStroke(id))]
  const paths = strokes.map((s) => sampleSpline(s.pts, 16))
  const lens = paths.map((p) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0))
  const total = lens.reduce((a, b) => a + b, 0)
  const raw: P2[] = []
  paths.forEach((path, k) => {
    const count = Math.max(2, Math.round((lens[k] / total) * n))
    for (let i = 0; i < count; i++) {
      const f = (i / (count - 1)) * (path.length - 1)
      const j = Math.min(path.length - 2, Math.floor(f))
      const tt = f - j
      raw.push([path[j][0] + (path[j + 1][0] - path[j][0]) * tt, path[j][1] + (path[j + 1][1] - path[j][1]) * tt])
    }
  })
  while (raw.length < n) raw.push(raw[raw.length % Math.max(1, raw.length)])
  const pts = raw.slice(0, n)
  return { flat: pts.map(handToFlat), local: pts.map(handLocal) }
}

/** The film constellation's outline and lines as SVG path data, in the flat units above. */
export function flatPaths(): { outline: P2[]; lines: { id: LineId; pts: P2[] }[] } {
  return {
    outline: sampleSpline(getStroke('outline').pts, 10).map(handToFlat),
    lines: READ_ORDER.map((id) => ({ id, pts: sampleSpline(getStroke(id).pts, 14).map(handToFlat) })),
  }
}
