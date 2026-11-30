import { useMemo } from 'react'
import { getStroke, sampleSpline, toSvgPath, type P2 } from '../../lib/handGeometry'
import { hashString, rng } from '../../lib/rand'

// A hand drawn as a constellation: stars set along the outline and the five lines, joined by fine strokes. Each profile
// gets its own sky (the stars are placed from the profile's id), so two profiles never look alike. It echoes the
// constellation that the landing page's opening film draws.

const SIZE = 200
const STROKES = ['outline', 'heart', 'head', 'life', 'fate', 'sun'] as const

/** the same placement toSvgPath uses, so the stars sit on the strokes */
function placer() {
  const outline = sampleSpline(getStroke('outline').pts, 6)
  const xs = outline.map((p) => p[0])
  const ys = outline.map((p) => p[1])
  const minX = Math.min(...xs) - 0.04
  const maxX = Math.max(...xs) + 0.04
  const minY = Math.min(...ys) - 0.04
  const maxY = Math.max(...ys) + 0.04
  const k = (SIZE * 0.9) / Math.max(maxX - minX, maxY - minY)
  const ox = (SIZE - (maxX - minX) * k) / 2
  const oy = (SIZE - (maxY - minY) * k) / 2
  return ([x, y]: P2): P2 => [ox + (x - minX) * k, oy + (maxY - y) * k]
}

type Props = { seed: string; className?: string; /** draw the joining strokes brighter (hover, active) */ lit?: boolean }

export default function HandConstellation({ seed, className = '', lit = false }: Props) {
  const { stars, paths } = useMemo(() => {
    const rand = rng(hashString(seed) || 1)
    const place = placer()
    const stars: { x: number; y: number; r: number; bright: boolean; delay: number }[] = []
    STROKES.forEach((id) => {
      const pts = sampleSpline(getStroke(id).pts, 3)
      const step = id === 'outline' ? 3 + Math.floor(rand() * 2) : 2
      for (let i = 0; i < pts.length; i += step) {
        const [x, y] = place(pts[i])
        const bright = id !== 'outline' && rand() < 0.35
        stars.push({ x: x + (rand() - 0.5) * 1.6, y: y + (rand() - 0.5) * 1.6, r: bright ? 1.5 + rand() : 0.7 + rand() * 0.8, bright, delay: rand() * 4 })
      }
    })
    const paths = STROKES.map((id) => ({ id, d: toSvgPath(getStroke(id), { size: SIZE, perSegment: 6 }), line: id !== 'outline' }))
    return { stars, paths }
  }, [seed])

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={className} aria-hidden="true">
      {paths.map((p) => (
        <path
          key={p.id}
          d={p.d}
          fill="none"
          pathLength={1}
          strokeDasharray="1"
          className={`transition-[stroke-dashoffset,opacity] duration-[1200ms] ease-[var(--ease-out-expo)] ${p.line ? 'stroke-gold-ink' : 'stroke-ink'}`}
          style={{ strokeDashoffset: lit ? 0 : p.line ? 0.55 : 0, opacity: lit ? (p.line ? 0.9 : 0.35) : p.line ? 0.35 : 0.14 }}
          strokeWidth={p.line ? 1.1 : 0.7}
          strokeLinecap="round"
        />
      ))}
      {stars.map((s, i) => (
        <circle
          key={i}
          cx={s.x}
          cy={s.y}
          r={s.r}
          className={`${s.bright ? 'twinkle fill-gold-ink' : 'fill-ink'}`}
          style={{ opacity: s.bright ? 0.95 : 0.5, animationDelay: `${s.delay}s` }}
        />
      ))}
    </svg>
  )
}
