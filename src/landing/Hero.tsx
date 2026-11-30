import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { BRAND } from '../brand'
import Magnetic from '../components/Magnetic'
import { useSession } from '../state/session'
import { lang, t } from '../i18n'
import { goTo } from './goTo'
import { bigHand, CAPTION_SIDE, flatPaths, litLines, night, READ_ORDER, reel } from './night/state'

const LINE_NAME: Record<string, string> = {
  heart: t('Heart line'),
  head: t('Head line'),
  life: t('Life line'),
  fate: t('Fate line'),
  sun: t('Sun line'),
}

/** the one-line meaning tradition gives each line, set under its big name while it is read */
const LINE_MEANING: Record<string, string> = {
  life: t('Tradition links it to life’s journey.'),
  heart: t('Tradition links it to feelings.'),
  head: t('Tradition links it to thinking.'),
  fate: t('Tradition links it to direction.'),
  sun: t('Tradition links it to creativity.'),
}

/** the floating gold motes of the title screen: fixed positions, sizes and speeds, so every visit looks the same */
const MOTES = Array.from({ length: 26 }, (_, i) => {
  const r = (n: number) => {
    const v = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453
    return v - Math.floor(v)
  }
  return { x: 4 + r(1) * 92, y: 35 + r(2) * 60, s: 2 + Math.round(r(3) * 3), d: 9 + r(4) * 9, o: r(5) * 14 }
})

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const smooth = (a: number, b: number, v: number) => {
  const k = clamp01((v - a) / (b - a))
  return k * k * (3 - 2 * k)
}

/** which way each name sits from the end of its line (screen space): outward from the palm, so no stroke runs through it */
const LABEL_DIR: Record<string, [number, number]> = {
  heart: [-1, -0.25],
  head: [1, 0.2],
  life: [1, 0.45],
  fate: [-1, 0.45],
  sun: [0, -1],
}

/** true while a short click (not a hold) is playing one full read */
let heldByClick = false

/**
 * The layer over the 3D hand. During the opening film it draws the constellation's gold outline across the sky (the star dust
 * gathers along it); afterwards it sets each line's name at the end of the line while the palm is read. It also owns the one
 * loop that eases the hold.
 */
function HandLayer() {
  const film = useRef<SVGGElement>(null)
  const outline = useRef<SVGPathElement>(null)
  const lineEls = useRef<(SVGPathElement | null)[]>([])
  const labels = useRef<(HTMLSpanElement | null)[]>([])
  const leaders = useRef<(SVGLineElement | null)[]>([])
  const nodes = useRef<(SVGCircleElement | null)[]>([])
  const caps = useRef<(HTMLDivElement | null)[]>([])
  const barFill = useRef<(HTMLSpanElement | null)[]>([])
  const barEl = useRef<HTMLOListElement>(null)
  const flashEl = useRef<HTMLDivElement>(null)
  const moodEl = useRef<HTMLDivElement>(null)
  const widths = useRef<number[]>([])
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const on = () => setSize({ w: window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on, { passive: true })
    return () => window.removeEventListener('resize', on)
  }, [])

  const paths = useMemo(() => {
    const b = bigHand(size.w, size.h)
    const d = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(b.x + x * b.r).toFixed(1)} ${(b.y + y * b.r).toFixed(1)}`).join('')
    const f = flatPaths()
    return { outline: d(f.outline), lines: f.lines.map((l) => ({ id: l.id, d: d(l.pts) })) }
  }, [size])

  // the headline flies past the camera: each line scales up about the middle of the window, so it sweeps out of frame. The
  // origin is measured (not inside the frame loop) with the transform cleared, once the fonts are in and on every resize.
  useEffect(() => {
    const measure = () => {
      document.querySelectorAll<HTMLElement>('#hero-title .hero-line').forEach((el) => {
        const prev = el.style.transform
        el.style.transform = 'none'
        const r = el.getBoundingClientRect()
        el.style.transformOrigin = `${(window.innerWidth / 2 - r.left).toFixed(0)}px ${(window.innerHeight / 2 - r.top).toFixed(0)}px`
        el.style.transform = prev
      })
    }
    void document.fonts.ready.then(measure)
    window.addEventListener('resize', measure, { passive: true })
    ScrollTrigger.addEventListener('refresh', measure)
    return () => {
      window.removeEventListener('resize', measure)
      ScrollTrigger.removeEventListener('refresh', measure)
    }
  }, [])

  // the names' widths, read once (and again on resize), never inside the frame loop
  useEffect(() => {
    widths.current = labels.current.map((el) => el?.offsetWidth ?? 0)
  }, [size])

  useEffect(() => {
    let raf = 0
    let fullSince = 0
    let titleWas = 0
    // the page's own elements the film moves, looked up once (never inside the frame loop)
    const q = (sel: string) => Array.from(document.querySelectorAll<HTMLElement>(sel))
    const titleLines = q('#hero-title .hero-line')
    const fadeSoon = q('.hero-sub, .hero-cta, .hero-hold-m')
    const fadeFoot = q('.hero-foot')
    const heroEl = document.getElementById('hero')
    const hud = document.querySelector<HTMLElement>('.chapter-hud')
    const skip = document.querySelector<HTMLElement>('.hero-skip')
    let hudOff = false
    const tick = (now: number) => {
      // the hold eases in slowly (the reading is deliberate) and lets go quickly
      const target = night.holdTarget
      if (night.reduced) night.hold = target
      else night.hold += (target - night.hold) * (target > night.hold ? 0.03 : 0.08)
      if (night.hold > 0.985) {
        if (!fullSince) fullSince = now
        if (heldByClick && now - fullSince > 2600) {
          heldByClick = false
          night.holdTarget = 0
        }
      } else fullSince = 0

      // the film's constellation: drawn while the dust gathers, gone as it flies into the hand
      const I = night.intro
      const g = film.current
      if (g) {
        const show = I < 1 ? smooth(0.18, 0.46, I) * (1 - smooth(0.56, 0.7, I)) : 0
        g.style.opacity = String(show)
        g.style.display = show > 0.001 ? '' : 'none'
        const draw = smooth(0.18, 0.5, I)
        if (outline.current) outline.current.style.strokeDashoffset = String(1 - draw)
        lineEls.current.forEach((el, i) => el && (el.style.strokeDashoffset = String(1 - smooth(0.3 + i * 0.03, 0.54, I))))
      }

      // the pointer says "Hold" over the open sky, but only when there is something to hold: not during the opening film,
      // and not once the scroll film has begun
      const wantHold = I >= 1 && night.p <= 0.03
      if (heroEl && wantHold !== heroEl.hasAttribute('data-cursor-label')) {
        if (wantHold) heroEl.setAttribute('data-cursor-label', t('Hold'))
        else heroEl.removeAttribute('data-cursor-label')
      }

      // ---- the scroll film (see reel() in night/state.ts)
      const B = reel(night.p)
      if (B.title > 0.001 || titleWas > 0) {
        titleLines.forEach((el, i) => {
          if (B.title <= 0.001) {
            el.style.transform = ''
            el.style.opacity = ''
            return
          }
          const grow = 1 + B.title * B.title * (i ? 8 : 6)
          el.style.transform = `translate3d(0, ${((i ? 1 : -1) * B.title * 30).toFixed(1)}px, 0) scale(${grow.toFixed(3)})`
          el.style.opacity = String(1 - smooth(0.3, 0.9, B.title))
        })
        titleWas = B.title
      }
      const stage = (els: HTMLElement[], o: number, shift: number) => {
        els.forEach((el) => {
          if (o <= 0.001 && el.dataset.gone !== '1') return
          el.style.opacity = String(1 - o)
          el.style.transform = o > 0.001 ? `translate3d(0, ${(-o * shift).toFixed(1)}px, 0)` : ''
          el.style.pointerEvents = o > 0.4 ? 'none' : ''
          el.dataset.gone = o > 0.001 ? '1' : ''
        })
      }
      stage(fadeSoon, B.ui, 26)
      stage(fadeFoot, B.ui, 12)

      // the big names, one at a time, and the bar that counts the five
      READ_ORDER.forEach((_id, i) => {
        const c = caps.current[i]
        if (c) {
          const v = B.caps[i]
          c.style.opacity = String(v)
          c.style.transform = `translate3d(0, ${B.capY[i].toFixed(1)}px, 0)`
          c.style.visibility = v < 0.004 ? 'hidden' : 'visible'
        }
        const f = barFill.current[i]
        if (f) f.style.transform = `scaleX(${B.bar[i].toFixed(3)})`
      })
      if (barEl.current) barEl.current.style.opacity = String(B.readOn)

      // the dive: a warm bloom swells as the stars rush and the camera slips in, so the night never cuts, it dissolves into light
      if (flashEl.current) flashEl.current.style.opacity = (0.55 * Math.sin(Math.PI * clamp01((B.dive - 0.25) / 0.5))).toFixed(3)

      if (moodEl.current) moodEl.current.style.opacity = String(Math.max(0, 1 - smooth(0.03, 0.2, night.p)))

      // the chapter strip waits until the film is over, and the skip button is there only while it plays
      const filmOn = night.reel && night.p > 0.02 && night.p < 0.97
      if (hud && filmOn !== hudOff) {
        hudOff = filmOn
        hud.style.opacity = filmOn ? '0' : ''
        hud.style.pointerEvents = filmOn ? 'none' : ''
      }
      if (skip) {
        const on = B.readOn > 0.5
        skip.style.opacity = on ? '1' : '0'
        skip.style.visibility = on ? 'visible' : 'hidden'
      }

      // the names of the lines, at the end of each line, while the palm is read by holding
      const lit = litLines(night.hold)
      const reach = window.innerWidth < 768 ? 26 : 40
      READ_ORDER.forEach((id, i) => {
        const el = labels.current[i]
        const lead = leaders.current[i]
        const e = night.ends[id]
        if (!el) return
        const o = I >= 1 && e && e.z < 1 ? Math.max(0, (lit[id] - 0.5) * 2) * (1 - smooth(0.02, 0.08, night.p)) : 0
        el.style.opacity = String(o)
        if (lead) lead.style.opacity = String(o)
        const node = nodes.current[i]
        if (node) {
          node.style.opacity = String(o)
          if (e) {
            node.setAttribute('cx', e.x.toFixed(1))
            node.setAttribute('cy', e.y.toFixed(1))
          }
        }
        if (!e || o <= 0) return
        // the name sits a short way out from the end of the line, joined to it by a fine leader, and stays on the screen
        const [dx, dy] = LABEL_DIR[id]
        const len = Math.hypot(dx, dy)
        const tx = e.x + (dx / len) * reach
        const ty = e.y + (dy / len) * reach
        const w = widths.current[i] || 80
        const ax = dx < -0.3 ? -w : dx > 0.3 ? 0 : -w / 2
        const x = Math.min(window.innerWidth - w - 8, Math.max(8, tx + ax))
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${(ty - 12).toFixed(1)}px, 0)`
        if (lead) {
          lead.setAttribute('x1', e.x.toFixed(1))
          lead.setAttribute('y1', e.y.toFixed(1))
          lead.setAttribute('x2', tx.toFixed(1))
          lead.setAttribute('y2', ty.toFixed(1))
        }
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  return (
    <div className="pointer-events-none fixed inset-0 z-[1]" aria-hidden="true">
      {/* the title screen's mood: a slow mist drifts, and gold motes float up like fireflies */}
      <div ref={moodEl} className="absolute inset-0 max-md:hidden">
        <div className="mist absolute -left-[10%] top-[30%] h-[60%] w-[60%]" />
        <div className="mist mist-b absolute -right-[10%] top-[40%] h-[55%] w-[55%]" />
        {MOTES.map((m, i) => (
          <span key={i} className="mote absolute rounded-full bg-gold-ink" style={{ left: `${m.x}%`, top: `${m.y}%`, width: m.s, height: m.s, animationDuration: `${m.d}s`, animationDelay: `-${m.o}s` }} />
        ))}
      </div>
      <div
        ref={flashEl}
        className="absolute inset-0"
        style={{ opacity: 0, background: 'radial-gradient(ellipse 60% 55% at 50% 46%, var(--gold-ink), transparent 70%)' }}
      />
      <svg width={size.w} height={size.h} className="absolute inset-0 overflow-visible">
        <defs>
          <filter id="film-glow" x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="2.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g ref={film} style={{ opacity: 0, display: 'none' }} filter="url(#film-glow)">
          <path ref={outline} d={paths.outline} fill="none" pathLength={1} strokeDasharray="1" strokeDashoffset="1" className="stroke-gold-ink" strokeWidth="1.1" />
          {paths.lines.map((l, i) => (
            <path
              key={l.id}
              ref={(el) => {
                lineEls.current[i] = el
              }}
              d={l.d}
              fill="none"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset="1"
              className="stroke-accent-ink"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          ))}
        </g>
        {READ_ORDER.map((id, i) => (
          <circle
            key={`n-${id}`}
            ref={(el) => {
              nodes.current[i] = el
            }}
            r="2.6"
            className="fill-gold-ink"
            filter="url(#film-glow)"
            style={{ opacity: 0 }}
          />
        ))}
        {READ_ORDER.map((id, i) => (
          <line
            key={id}
            ref={(el) => {
              leaders.current[i] = el
            }}
            className="stroke-gold-ink/60"
            strokeWidth="1"
            style={{ opacity: 0 }}
          />
        ))}
      </svg>
      {READ_ORDER.map((id, i) => (
        <span
          key={id}
          ref={(el) => {
            labels.current[i] = el
          }}
          className="absolute left-0 top-0 whitespace-nowrap rounded-full border border-gold-ink/30 bg-paper/75 px-3 py-1 text-[0.78rem] font-medium text-ink backdrop-blur-sm"
          style={{ opacity: 0 }}
        >
          {LINE_NAME[id]}
        </span>
      ))}

      {/* the film's big names: one up at a time, on the side opposite the hand (a phone sets them low, under the hand) */}
      {READ_ORDER.map((id, i) => {
        const side = CAPTION_SIDE[i]
        return (
          <div
            key={`cap-${id}`}
            className={`absolute inset-0 flex px-6 max-md:items-end max-md:pb-[17svh] md:items-center md:px-[5vw] ${side < 0 ? 'md:justify-start' : 'md:justify-end md:text-right'}`}
          >
            <div
              ref={(el) => {
                caps.current[i] = el
              }}
              className="max-w-[36rem]"
              style={{ opacity: 0, visibility: 'hidden' }}
            >
              <p
                className={`font-display font-light italic text-gold-ink ${lang === 'en' ? 'leading-[0.92]' : lang === 'si' ? 'leading-[1.4]' : 'leading-[1.28]'}`}
                style={{ fontSize: lang === 'en' ? 'clamp(3.6rem,10.5vw,10.5rem)' : 'calc(clamp(3.6rem,10.5vw,10.5rem) * var(--display-scale, 1))' }}
              >
                {LINE_NAME[id].split(' ').map((w) => (
                  <span key={w} className="block">
                    {w}
                  </span>
                ))}
              </p>
              <p className="mt-5 max-w-[22rem] text-[0.98rem] leading-relaxed text-muted md:mt-7 md:ml-auto md:text-[1.06rem]">{LINE_MEANING[id]}</p>
            </div>
          </div>
        )
      })}

      {/* how far through the five lines the reading is */}
      <ol
        ref={barEl}
        className="absolute inset-x-6 bottom-[calc(1.5rem+env(safe-area-inset-bottom))] mx-auto flex max-w-[34rem] gap-3"
        style={{ opacity: 0 }}
      >
        {READ_ORDER.map((id, i) => (
          <li key={id} className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="relative block h-px overflow-hidden bg-ink/20">
              <span
                ref={(el) => {
                  barFill.current[i] = el
                }}
                className="absolute inset-0 origin-left bg-gold-ink"
                style={{ transform: 'scaleX(0)' }}
              />
            </span>
            <span className="truncate text-[0.74rem] text-muted max-md:hidden">{LINE_NAME[id]}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The control that reads the palm: hold it (or the sky) to light the lines, or click it for one full read. */
function HoldControl() {
  const ring = useRef<SVGCircleElement>(null)
  const [stateText, setStateText] = useState(0) // 0 idle, 1 reading, 2 read
  const downAt = useRef(0)

  useEffect(() => {
    let raf = 0
    let last = -1
    const tick = () => {
      if (ring.current) ring.current.style.strokeDashoffset = String(1 - night.hold)
      const s = night.hold > 0.97 ? 2 : night.holdTarget > 0 || night.hold > 0.05 ? 1 : 0
      if (s !== last) {
        last = s
        setStateText(s)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  const press = () => {
    downAt.current = performance.now()
    heldByClick = false
    night.holdTarget = 1
  }
  const release = () => {
    if (!downAt.current) return
    const quick = performance.now() - downAt.current < 280
    downAt.current = 0
    if (quick) heldByClick = true
    else night.holdTarget = 0
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, down: boolean) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    if (down && !e.repeat) press()
    if (!down) release()
  }

  const label = [t('Hold to read the lines'), t('Reading the lines…'), t('Lines read')][stateText]
  return (
    <button
      type="button"
      className="hero-hold group flex min-h-12 items-center gap-4 text-left"
      onPointerDown={(e: ReactPointerEvent<HTMLButtonElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        press()
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onKeyDown={(e) => onKey(e, true)}
      onKeyUp={(e) => onKey(e, false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="relative grid h-12 w-12 shrink-0 place-items-center">
        <svg viewBox="0 0 48 48" className="absolute inset-0 -rotate-90" aria-hidden="true">
          <circle cx="24" cy="24" r="22.5" fill="none" className="stroke-ink/20" strokeWidth="1" />
          <circle ref={ring} cx="24" cy="24" r="22.5" fill="none" pathLength={1} strokeDasharray="1" strokeDashoffset="1" className="stroke-gold-ink" strokeWidth="1.5" />
        </svg>
        <span className="h-2 w-2 rounded-full bg-gold-ink shadow-[0_0_12px_var(--gold-ink)] transition-transform duration-500 group-active:scale-150" aria-hidden="true" />
      </span>
      <span className="text-[0.86rem] text-ink/85" aria-live="polite">
        {label}
      </span>
    </button>
  )
}

export default function Hero() {
  const { status, session } = useSession()
  const inside = status === 'ready' && !!session

  // pressing and holding anywhere on the open sky (not on a link or a button) reads the palm too
  const onSkyDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (night.p > 0.03) return
    if ((e.target as Element).closest('a, button')) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    heldByClick = false
    night.holdTarget = 1
  }
  const onSkyUp = () => {
    if (!heldByClick) night.holdTarget = 0
  }

  return (
    <section
      id="hero"
      aria-labelledby="hero-title"
      onPointerDown={onSkyDown}
      onPointerUp={onSkyUp}
      onPointerLeave={onSkyUp}
      onPointerCancel={onSkyUp}
      className="relative flex min-h-[100svh] select-none flex-col px-5 pb-6 pt-24 md:px-10 md:pb-8 lg:px-14"
    >
      <HandLayer />
      {night.reel && (
        <a
          href="#closer"
          onClick={goTo('closer')}
          className="hero-skip pointer-events-auto fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom))] right-5 z-[3] rounded-full border border-ink/25 bg-paper/70 px-4 py-2 text-[0.8rem] text-ink/85 backdrop-blur-sm transition-opacity duration-300 hover:border-gold-ink/60 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-ink md:right-10"
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          {t('Skip the reading')}
        </a>
      )}

      <div data-cursor-label="" className="relative z-[2] flex flex-1 flex-col justify-end max-md:pt-[44svh] md:items-end md:justify-center md:pr-[6.5vw] md:text-right">
        {/* on a phone the hold sits right under the hand, in the first screen */}
        <div className="hero-hold-m mb-5 md:hidden">
          <HoldControl />
        </div>
        <h1
          id="hero-title"
          className={`hero-title ${night.reduced ? '' : 'gen-wait'} font-display font-light leading-[0.95] md:max-w-[50vw] ${
            lang === 'en' ? 'text-[clamp(3.4rem,8vw,9rem)]' : 'text-[calc(clamp(3.4rem,8vw,9rem)*var(--display-scale,1))]'
          }`}
        >
          <span className="hero-line block">{t('Your hands,')}</span>
          <span className="hero-line block italic text-accent-ink">{t('read gently.')}</span>
        </h1>
        <p className="hero-sub mt-6 max-w-[48rem] text-[0.98rem] [text-shadow:0_0_14px_var(--paper),0_0_28px_var(--paper)] leading-relaxed text-muted md:hidden">{t(BRAND.tagline)}</p>
        <div className="hero-cta mt-7 flex flex-wrap items-center gap-3 md:mt-9 md:justify-end">
          <Magnetic>
            <Link to={inside ? '/app' : '/app/new'} className="btn btn-primary !px-6 !py-4 text-[0.92rem]">
              {inside ? t('Open your dashboard') : t('Begin as a guest')}
            </Link>
          </Magnetic>
          <Magnetic>
            <Link to={inside ? '/app/new' : '/signin'} className="btn btn-ghost !px-6 !py-4 text-[0.92rem]">
              {inside ? t('New reading') : t('Sign in')}
            </Link>
          </Magnetic>
        </div>
      </div>

      <div className="hero-foot relative z-[2] mt-10 flex items-center justify-between gap-6 border-t rule pt-4 max-md:hidden">
        <HoldControl />
        <p className="hero-meta hidden max-w-[16rem] text-right text-[0.82rem] text-muted sm:block">{t('No account needed · Photos are not kept')}</p>
      </div>
    </section>
  )
}
