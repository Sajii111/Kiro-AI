import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { BRAND } from '../brand'
import { ambient } from '../lib/ambient'
import { HAND_STROKES, toSvgPath } from '../lib/handGeometry'
import { startPreload, useLoadProgress } from '../lib/loading'
import { t } from '../i18n'

// The preloader. While the real work loads (fonts, the night scene, a wake-up call to the server) a small palm draws
// itself and a counter climbs to 100. Then the visitor chooses how to come in: with the music or in silence. Choosing is
// also the click a browser needs before a page may play sound. The panel then lifts away like a shutter.
//
// It never makes anyone wait longer than loading takes, except for a short minimum so the drawing can finish. Esc (or
// either button) goes straight in. With "reduce motion" nothing draws or slides: the counter jumps and the panel fades.

const MIN_SECONDS = 1.8
const PATHS = HAND_STROKES.filter((s) => s.kind !== 'crease').map((s) => ({ id: s.id, line: s.kind === 'line', d: toSvgPath(s, { size: 200, perSegment: 6 }) }))
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Props = {
  /** the panel starts to lift: the landing page is let in */
  onReveal: () => void
  /** the panel is gone */
  onDone: () => void
}

export default function Preloader({ onReveal, onDone }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const real = useLoadProgress()
  const realRef = useRef(real)
  useEffect(() => {
    realRef.current = real
  }, [real])
  const [p, setP] = useState(0)
  const [ready, setReady] = useState(false)
  const leaving = useRef(false)
  const calls = useRef({ onReveal, onDone })
  useEffect(() => {
    calls.current = { onReveal, onDone }
  })

  useEffect(() => {
    startPreload()
    const t0 = performance.now()
    let raf = 0
    let shown = 0
    const step = (now: number) => {
      const timeCap = reduced() ? 1 : Math.min(1, (now - t0) / (MIN_SECONDS * 1000))
      const want = Math.min(realRef.current, timeCap)
      shown += (want - shown) * 0.12
      if (want >= 0.999 && shown > 0.995) shown = 1
      setP(shown)
      if (shown >= 1) {
        setReady(true)
        return
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])

  // the counter and the drawing make way for the two doors
  useGSAP(
    () => {
      if (!ready || reduced()) return
      gsap
        .timeline()
        .to('.pl-count', { yPercent: -110, opacity: 0, duration: 0.8, ease: 'expo.in' })
        .from('.pl-choice > *', { y: 18, opacity: 0, duration: 0.9, stagger: 0.08, ease: 'expo.out' }, '-=0.15')
    },
    { scope: root, dependencies: [ready] },
  )

  const enter = (sound: 'on' | 'off' | 'keep') => {
    if (leaving.current) return
    leaving.current = true
    const mode = ambient.getSnapshot()
    if (sound === 'on' && mode === 'off') ambient.toggle()
    if (sound === 'off' && mode !== 'off') ambient.toggle()
    calls.current.onReveal()
    const el = root.current
    if (!el || reduced()) {
      gsap.to(el, { opacity: 0, duration: reduced() ? 0.3 : 0, onComplete: () => calls.current.onDone() })
      return
    }
    gsap
      .timeline({ onComplete: () => calls.current.onDone() })
      .to('.pl-inner', { y: -40, opacity: 0, duration: 0.6, ease: 'expo.in' })
      .to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.1, ease: 'expo.inOut' }, '-=0.2')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') enter('keep')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const pct = Math.round(p * 100)
  return (
    <div
      ref={root}
      className="fixed inset-0 z-[100] flex flex-col bg-paper px-5 py-5 md:px-10 md:py-7"
      style={{ clipPath: 'inset(0% 0% 0% 0%)' }}
      role="dialog"
      aria-modal="true"
      aria-label={t('{name} is loading', { name: BRAND.name })}
    >
      <div className="pl-inner flex flex-1 flex-col">
        <div className="flex items-center justify-between text-[0.78rem] text-muted">
          <span>{BRAND.name}</span>
          <span>{t('Palm reading')}</span>
        </div>

        <div className="grid flex-1 place-items-center">
          <div className="flex flex-col items-center">
            <svg viewBox="0 0 200 200" className="h-36 w-36 md:h-44 md:w-44" aria-hidden="true">
              {PATHS.map((s, i) => (
                <path
                  key={s.id}
                  d={s.d}
                  fill="none"
                  pathLength={1}
                  strokeDasharray="1"
                  strokeDashoffset={1 - Math.min(1, Math.max(0, p * 1.35 - (s.line ? 0.2 + i * 0.05 : 0)))}
                  className={s.line ? 'stroke-accent-ink' : 'stroke-ink/60'}
                  strokeWidth={s.line ? 1.6 : 1}
                  strokeLinecap="round"
                />
              ))}
            </svg>
            <div className="mt-8 h-[7.5rem]">
              {!ready ? (
                <div className="mx-auto mt-3 h-px w-40 bg-ink/15" role="status">
                  <span className="sr-only">{t('Loading')}</span>
                  <div className="h-px origin-left bg-accent-ink" style={{ transform: `scaleX(${p})` }} />
                </div>
              ) : (
                <div className="pl-choice flex flex-col items-center gap-5">
                  <p className="flex items-center gap-2 text-[0.78rem] text-muted">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                      <path d="M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2v-3Zm16 0a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2v-3Z" />
                    </svg>
                    {t('Headphones recommended')}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button type="button" className="btn btn-primary min-w-[11rem]" onClick={() => enter('on')} autoFocus>
                      {t('Enter with sound')}
                    </button>
                    <button type="button" className="btn btn-ghost min-w-[11rem]" onClick={() => enter('off')}>
                      {t('Enter in silence')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-end justify-between gap-6">
          <p className="max-w-[18rem] text-[0.8rem] leading-snug text-muted">{t('A story, not a promise.')}</p>
          <p className="pl-count font-display text-[clamp(4.5rem,13vw,12rem)] font-light leading-[0.8] tabular text-ink/90" aria-hidden="true">
            {String(pct).padStart(3, '0')}
          </p>
        </div>
      </div>
    </div>
  )
}
