import { useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import Magnetic from '../components/Magnetic'
import { getStroke, mirror, toSvgPath, HAND_STROKES, type LineId } from '../lib/handGeometry'
import { useSession } from '../state/session'
import { LINES } from './content'
import { lang, t } from '../i18n'
import { night } from './night/state'

gsap.registerPlugin(ScrollTrigger, useGSAP)

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
/** A display size given as a clamp(); Sinhala and Tamil get it scaled down (see --display-scale in index.css). */
const displaySize = (en: string) => ({ fontSize: lang === 'en' ? en : `calc(${en} * var(--display-scale, 1))` })

/** The five line names running past in tall type: the hero's lines, set loose. */
export function Marquee() {
  return (
    // after the hero film's dive the marquee is already on its way up under the last of the warp (no dead scroll between scenes)
    <div className={`relative z-[2] overflow-hidden border-y rule bg-paper/50 py-5 backdrop-blur-sm md:py-7 ${night.reel ? '-mt-[38svh]' : ''}`} aria-hidden="true">
      <div className="marquee flex w-max font-display text-[clamp(2.4rem,6vw,5.6rem)] font-light leading-none">
        {[0, 1].map((k) => (
          <div key={k} className="flex shrink-0 items-center gap-8 pr-8 md:gap-14 md:pr-14">
            {LINES.map((l, i) => (
              <span key={l} className="flex items-center gap-8 md:gap-14">
                <span className={i % 2 ? 'text-transparent [-webkit-text-stroke:1px_var(--ink)]' : ''}>{l}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" className="text-accent-ink" aria-hidden="true">
                  <path d="M12 0l2.6 9.4L24 12l-9.4 2.6L12 24l-2.6-9.4L0 12l9.4-2.6z" fill="currentColor" />
                </svg>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * "Come a little closer": one paragraph that lights up word by word as it is scrolled past. The words are already in the
 * page at full strength for screen readers and without motion; only their brightness is driven.
 */
export function Manifesto() {
  const root = useRef<HTMLElement>(null)
  const body = t(
    'Your left and right hands are read side by side, so bring one photo of each. Before anything else we check the light, the focus and the framing, and tell you plainly how to retake a photo that will not work.',
  )
  const words = useMemo(() => body.split(/(\s+)/), [body])

  useGSAP(
    () => {
      if (reduced()) return
      gsap.fromTo(
        '.mf-word',
        { opacity: 0.16 },
        {
          opacity: 1,
          ease: 'none',
          stagger: 0.08,
          scrollTrigger: { trigger: '.mf-text', start: 'top 78%', end: 'bottom 42%', scrub: 0.6 },
        },
      )
    },
    { scope: root },
  )

  return (
    <section id="closer" ref={root} aria-labelledby="closer-title" className="relative z-[2] px-5 py-[18svh] md:px-10 lg:px-14">
      <div className="mx-auto grid max-w-[92rem] gap-10 md:grid-cols-[minmax(0,18rem)_1fr] md:gap-16">
        <h2 id="closer-title" className="text-[0.82rem] text-muted md:pt-4">
          {t('Come a little closer.')}
        </h2>
        <p className="mf-text font-display font-light leading-[1.04]" style={displaySize('clamp(2.1rem,4.8vw,5rem)')}>
          {words.map((w, i) => (/^\s+$/.test(w) ? w : <span key={i} className="mf-word">{w}</span>))}
        </p>
      </div>
    </section>
  )
}

// ------------------------------------------------------------------------------------------------ the ring of lines

const MEANING: Record<LineId, string> = {
  heart: t('Feeling, closeness and the way you love.'),
  head: t('How you think, decide and learn.'),
  life: t('Energy, roots and the big turns in the road.'),
  fate: t('Work, purpose and the path you choose.'),
  sun: t('Creativity, joy and being seen.'),
}
const RING: LineId[] = ['heart', 'head', 'life', 'fate', 'sun']
const LEFT = mirror(HAND_STROKES)

/** A small engraved palm with one line lit. */
function LinePlate({ id, left }: { id: LineId; left: boolean }) {
  const strokes = left ? LEFT : HAND_STROKES
  const outline = strokes.find((s) => s.id === 'outline')!
  const line = strokes.find((s) => s.id === id)!
  const others = strokes.filter((s) => s.kind === 'line' && s.id !== id)
  return (
    <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true">
      <path d={toSvgPath(outline, { size: 200 })} fill="none" className="stroke-ink/35" strokeWidth="0.8" />
      {others.map((s) => (
        <path key={s.id} d={toSvgPath(s, { size: 200 })} fill="none" className="stroke-ink/20" strokeWidth="0.8" />
      ))}
      <path d={toSvgPath(line, { size: 200 })} fill="none" className="stroke-accent-ink" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

/**
 * The lines, twice over (left hand and right hand), on ten plates arranged in a ring that turns as the page is scrolled.
 * The plate facing the visitor is bright; the ones turning away dim.
 */
export function LinesRing() {
  const root = useRef<HTMLElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const cards = useRef<(HTMLLIElement | null)[]>([])
  const plates = useMemo(() => [...RING.map((id) => ({ id, left: false })), ...RING.map((id) => ({ id, left: true }))], [])
  const step = 360 / plates.length

  useGSAP(
    () => {
      const apply = (deg: number) => {
        if (ring.current) ring.current.style.transform = `translateZ(calc(var(--ring-r) * -1)) rotateX(-6deg) rotateY(${deg}deg)`
        cards.current.forEach((el, i) => {
          if (!el) return
          const a = (((i * step + deg) % 360) + 360) % 360
          const facing = Math.cos((a * Math.PI) / 180)
          el.style.opacity = String(0.12 + 0.88 * Math.max(0, facing) ** 1.6)
          el.style.filter = facing > 0.7 ? 'none' : `blur(${((0.7 - facing) * 2.4).toFixed(2)}px)`
        })
      }
      apply(0)
      if (reduced()) return
      const st = ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: '+=220%',
        pin: '.ring-stage',
        scrub: 0.8,
        onUpdate: (self) => apply(-self.progress * (360 - step)),
      })
      return () => st.kill()
    },
    { scope: root },
  )

  return (
    <section id="lines" ref={root} aria-labelledby="lines-title" className="relative z-[2]">
      <div className="ring-stage relative flex min-h-[100svh] flex-col overflow-hidden px-5 pb-10 pt-24 md:px-10 lg:px-14">
        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <h2 id="lines-title" className="max-w-[44rem] font-display font-light leading-[0.98]" style={displaySize('clamp(2.6rem,6.2vw,6.4rem)')}>
            {t('Five lines.')} <span className="italic text-accent-ink">{t('Two hands.')}</span>
          </h2>
          <p className="max-w-[24rem] text-muted md:pb-3">{t('Each line is looked for in both photos. Keep scrolling to turn the ring and meet them.')}</p>
        </div>

        <div className="relative flex flex-1 items-center justify-center [perspective:1600px] max-md:[perspective:1000px]">
          <div ref={ring} className="relative h-[28rem] w-[17.5rem] [--ring-r:34rem] [transform-style:preserve-3d] max-md:h-[20rem] max-md:w-[12.5rem] max-md:[--ring-r:17rem]">
            <ul aria-label={t('The lines')} className="absolute inset-0 [transform-style:preserve-3d]">
              {plates.map((p, i) => (
                <li
                  key={`${p.left ? 'l' : 'r'}-${p.id}`}
                  ref={(el) => {
                    cards.current[i] = el
                  }}
                  className="card absolute inset-0 flex flex-col p-5 [backface-visibility:hidden]"
                  style={{ transform: `rotateY(${i * step}deg) translateZ(var(--ring-r))` }}
                >
                  <div className="flex items-center justify-between text-[0.78rem] text-muted">
                    <span>{p.left ? t('Left hand') : t('Right hand')}</span>
                    <span className="tabular">
                      {String((i % 5) + 1).padStart(2, '0')}/05
                    </span>
                  </div>
                  <div className="my-3 flex-1">
                    <LinePlate id={p.id} left={p.left} />
                  </div>
                  <h3 className="font-display text-[2.1rem] font-light italic leading-none max-md:text-[1.6rem]">{LINES[RING.indexOf(p.id)]}</h3>
                  <p className="mt-2 text-[0.82rem] leading-snug text-muted">{MEANING[p.id]}</p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

// ------------------------------------------------------------------------------------------------ chat and lock

/** The reading opens a chat: shown as a short sample exchange, labelled as an illustration. */
export function ChatChapter() {
  const qs = [t('Explain my heart line'), t('How do my hands differ?'), t('Which line was unclear?')]
  return (
    <section id="ask" aria-labelledby="ask-title" className="relative z-[2] px-5 py-[16svh] md:px-10 lg:px-14">
      <div className="mx-auto grid max-w-[92rem] items-center gap-14 lg:grid-cols-2 lg:gap-24">
        <div>
          <h2 id="ask-title" className="font-display font-light leading-[0.98]" style={displaySize('clamp(3rem,7vw,7rem)')}>
            {t('Ask anything.')}
          </h2>
          <p className="mt-8 max-w-[34rem] text-[1.02rem] leading-relaxed text-muted">
            {t(
              'Your reading opens a chat that knows your reading: which lines were found, which were not, and what each hand showed. It stays with one person and one reading at a time, so nothing leaks between profiles.',
            )}
          </p>
          <p className="mt-6 max-w-[34rem] border-t rule pt-5 text-sm text-muted">
            {t('Always read from your own lines. Never medical, financial or relationship advice.')}
          </p>
        </div>
        <ul aria-label={t('Example questions')} className="flex flex-col gap-3">
          {qs.map((q, i) => (
            <li
              key={q}
              className="card flex items-center justify-between gap-6 px-5 py-5 transition-colors duration-500 hover:border-accent md:px-7 md:py-6"
              style={{ marginLeft: `${i * 6}%` }}
            >
              <span className="font-display text-[clamp(1.4rem,2.4vw,2.2rem)] font-light leading-tight">“{q}”</span>
              <span className="text-[0.78rem] text-muted tabular">0{i + 1}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/** The palm lock: a scanning plate that draws one palm and seals it. */
export function LockChapter() {
  const root = useRef<HTMLElement>(null)
  const pathEl = useRef<SVGPathElement>(null)
  const lineEls = useRef<(SVGPathElement | null)[]>([])
  const lines = useMemo(() => HAND_STROKES.filter((s) => s.kind === 'line'), [])

  useEffect(() => {
    const el = root.current
    if (!el) return
    if (reduced()) {
      lineEls.current.forEach((p) => p && (p.style.strokeDashoffset = '0'))
      if (pathEl.current) pathEl.current.style.strokeDashoffset = '0'
      return
    }
    const st = ScrollTrigger.create({
      trigger: el,
      start: 'top 70%',
      end: 'center 45%',
      scrub: 0.6,
      onUpdate: (self) => {
        const k = self.progress
        if (pathEl.current) pathEl.current.style.strokeDashoffset = String(1 - Math.min(1, k * 1.6))
        lineEls.current.forEach((p, i) => p && (p.style.strokeDashoffset = String(1 - Math.min(1, Math.max(0, (k - 0.35 - i * 0.08) * 3)))))
        el.style.setProperty('--seal', String(Math.max(0, (k - 0.85) / 0.15)))
      },
    })
    return () => st.kill()
  }, [])

  const outline = useMemo(() => toSvgPath(getStroke('outline'), { size: 200 }), [])
  return (
    <section id="lock" ref={root} aria-labelledby="lock-title" className="relative z-[2] px-5 py-[16svh] md:px-10 lg:px-14">
      <div className="mx-auto grid max-w-[92rem] items-center gap-14 lg:grid-cols-[1fr_1.1fr] lg:gap-24">
        <div className="ticks relative mx-auto aspect-square w-full max-w-[30rem] border rule p-8 lg:order-2">
          <div className="scan absolute inset-0 overflow-hidden" aria-hidden="true" />
          <svg viewBox="0 0 200 200" className="relative h-full w-full" aria-hidden="true">
            <path ref={pathEl} d={outline} fill="none" pathLength={1} strokeDasharray="1" strokeDashoffset="1" className="stroke-ink/70" strokeWidth="0.9" />
            {lines.map((s, i) => (
              <path
                key={s.id}
                ref={(el) => {
                  lineEls.current[i] = el
                }}
                d={toSvgPath(s, { size: 200 })}
                fill="none"
                pathLength={1}
                strokeDasharray="1"
                strokeDashoffset="1"
                className="stroke-accent-ink"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            ))}
          </svg>
          <p
            className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-[0.78rem]"
            style={{ opacity: 'var(--seal, 0)' }}
          >
            <span className="text-detected">{t('Authentication Successful')}</span>
            <span className="text-muted tabular">0.91 / 0.48</span>
          </p>
        </div>
        <div>
          <h2 id="lock-title" className="font-display font-light leading-[0.98]" style={displaySize('clamp(3rem,6.6vw,6.6rem)')}>
            {t('Your palm is also the key.')}
          </h2>
          <p className="mt-8 max-w-[34rem] text-[1.02rem] leading-relaxed text-muted">
            {t('Lock any hand profile with a palm. Only that palm opens it, every attempt is written to a log, and the photo itself is never kept.')}
          </p>
          <p className="mt-6 text-[0.78rem] text-muted">{t('Sample result, for illustration')}</p>
        </div>
      </div>
    </section>
  )
}

export function FinalCta() {
  const { status, session } = useSession()
  const inside = status === 'ready' && !!session
  return (
    <section id="cta" aria-labelledby="cta-title" className="relative z-[2] overflow-hidden px-5 pb-[14svh] pt-[10svh] md:px-10 lg:px-14">
      <div className="mx-auto max-w-[92rem] border-t rule pt-14">
        <h2 id="cta-title" className="font-display font-light leading-[0.95]" style={displaySize('clamp(3.4rem,9.4vw,10rem)')}>
          {t('Let’s meet your hands.')}
        </h2>
        <div className="mt-12 flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <Magnetic>
              <Link to={inside ? '/app' : '/app/new'} className="btn btn-primary !px-7 !py-4 text-[0.95rem]">
                {inside ? t('Open your dashboard') : t('Begin as a guest')} <span className="btn-arrow" aria-hidden="true">→</span>
              </Link>
            </Magnetic>
            <Magnetic>
              <Link to={inside ? '/app/new' : '/signin'} className="btn btn-ghost !px-7 !py-4 text-[0.95rem]">
                {inside ? t('Start a new reading') : t('Sign in or create an account')}
              </Link>
            </Magnetic>
          </div>
          <p className="max-w-[26rem] text-sm text-muted">
            {t('Guest readings are temporary. Create an account to keep profiles, readings and chats, and delete them whenever you like.')}
          </p>
        </div>
      </div>
    </section>
  )
}

