import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import CanvasView from '../components/CanvasView'
import StatusDot from '../components/StatusDot'
import { handFrame, getStroke, sampleSpline, type LineId } from '../lib/handGeometry'
import type { PipelineStages } from '../lib/stageFilters'
import { STATUS_LABEL, type FeatureStatus } from '../lib/status'
import { HOW_STEPS, LINES, STAGES } from './content'
import { usePipeline } from './usePipeline'
import { lang, t } from '../i18n'

gsap.registerPlugin(ScrollTrigger, useGSAP)

// "How it works": one instrument plate on the right that changes with each of the six steps, and the step list on the
// left. On a normal visit the section is pinned for about five screens of scrolling. With "reduce motion" the steps are
// a plain list, each with its own plate.

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** the sample analysis shown on step 4 (an illustration: the same placement as the sample palm, so the lines land on it) */
const SAMPLE: { id: LineId; status: FeatureStatus }[] = [
  { id: 'heart', status: 'detected' },
  { id: 'head', status: 'detected' },
  { id: 'life', status: 'detected' },
  { id: 'fate', status: 'uncertain' },
  { id: 'sun', status: 'not_visible' },
]
const LINE_LABEL: Record<LineId, string> = { heart: LINES[0], head: LINES[1], life: LINES[2], fate: LINES[3], sun: LINES[4] }

function linePath(id: LineId, w: number, h: number) {
  const P = handFrame(w, h).toPx
  return sampleSpline(getStroke(id).pts, 12)
    .map(P)
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join('')
}

function Photo({ stages, mirrored = false, className = '' }: { stages: PipelineStages; mirrored?: boolean; className?: string }) {
  return (
    <div className={`overflow-hidden ${className}`} style={mirrored ? { transform: 'scaleX(-1)' } : undefined}>
      <CanvasView source={stages.original} />
    </div>
  )
}

/** Cycles through the six processing stages while it is on screen. */
function StageCycle({ stages, live }: { stages: PipelineStages; live: boolean }) {
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!live || reduced()) return
    const id = window.setInterval(() => setI((v) => (v + 1) % STAGES.length), 1100)
    return () => window.clearInterval(id)
  }, [live])
  const s = STAGES[i]
  return (
    <div className="relative h-full w-full">
      <CanvasView source={stages[s.key]} />
      <p className="absolute bottom-3 left-3 bg-paper/85 px-2.5 py-1.5 text-[0.78rem]">
        <span className="tabular text-accent-ink">0{i + 1}</span> · {s.label}
      </p>
    </div>
  )
}

function Plate({ step, stages, live }: { step: number; stages: PipelineStages | null; live: boolean }) {
  if (!stages) return <div className="h-full w-full animate-pulse bg-ink/5" />
  const W = 520
  const H = 660
  switch (step) {
    case 0:
      return (
        <div className="grid h-full grid-cols-2 gap-px bg-[var(--line)]">
          <div className="relative">
            <Photo stages={stages} mirrored className="h-full" />
            <span className="absolute left-3 top-3 text-[0.78rem]">{t('Left hand')}</span>
          </div>
          <div className="relative">
            <Photo stages={stages} className="h-full" />
            <span className="absolute left-3 top-3 text-[0.78rem]">{t('Right hand')}</span>
          </div>
        </div>
      )
    case 1:
      return (
        <div className="scan relative h-full overflow-hidden">
          <Photo stages={stages} className="h-full" />
          <div className="absolute inset-[12%] border border-accent/60" aria-hidden="true" />
        </div>
      )
    case 2:
      return <StageCycle stages={stages} live={live} />
    case 3:
      return (
        <div className="relative h-full">
          <div className="absolute inset-0 opacity-70">
            <CanvasView source={stages.gray} />
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
            {SAMPLE.filter((l) => l.status !== 'not_visible').map((l) => (
              <path
                key={l.id}
                d={linePath(l.id, W, H)}
                fill="none"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={l.status === 'uncertain' ? '12 10' : undefined}
                className={l.status === 'detected' ? 'stroke-detected' : 'stroke-uncertain'}
              />
            ))}
          </svg>
          <ul className="absolute bottom-3 left-3 flex flex-col gap-1.5 bg-paper/85 p-3">
            {SAMPLE.map((l) => (
              <li key={l.id} className="flex items-center gap-2 text-[0.78rem]">
                <StatusDot status={l.status} />
                <span>{LINE_LABEL[l.id]}</span>
                <span className="text-muted">· {STATUS_LABEL[l.status]}</span>
              </li>
            ))}
          </ul>
        </div>
      )
    case 4:
      return (
        <div className="reader-card flex h-full flex-col justify-center gap-5 p-7 md:p-9">
          <p className="rc-in flex items-center justify-between text-[0.78rem] text-muted">
            <span>{t('Sample reading.')}</span>
            <span className="inline-flex items-center gap-2">
              <StatusDot status="detected" />
              {t('Checked against the results')}
            </span>
          </p>
          <h4 className="rc-in font-display text-[clamp(1.8rem,2.6vw,2.4rem)] font-light leading-none">{LINE_LABEL.heart}</h4>
          <div className="rc-in border-t rule pt-4">
            <p className="text-[0.78rem] text-gold-ink">{t('What the photo shows')}</p>
            <p className="mt-2 text-[0.92rem] leading-relaxed text-ink/90">
              {t('A long, clear line across the upper palm that curves gently and ends beneath the index finger.')}
            </p>
          </div>
          <div className="rc-in border-t rule pt-4">
            <p className="text-[0.78rem] text-accent-ink">{t('What tradition says')}</p>
            <p className="mt-2 text-[0.92rem] leading-relaxed text-ink/90">{t('Tradition reads a line like this as warmth you give freely.')}</p>
          </div>
          <ul className="rc-in flex flex-wrap gap-x-4 gap-y-1.5 border-t rule pt-4">
            {SAMPLE.map((l) => (
              <li key={l.id} className="inline-flex items-center gap-2 text-[0.78rem] text-muted">
                <StatusDot status={l.status} />
                {LINE_LABEL[l.id]}
              </li>
            ))}
          </ul>
        </div>
      )
    default:
      return (
        <div className="flex h-full flex-col">
          <div className="grid h-[42%] grid-cols-2 gap-px bg-[var(--line)]">
            <Photo stages={stages} mirrored className="h-full" />
            <Photo stages={stages} className="h-full" />
          </div>
          <div className="flex flex-1 flex-col justify-end gap-3 p-5 md:p-6">
            <p className="ml-auto max-w-[80%] rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 text-[0.88rem] text-paper">{t('Explain my heart line')}</p>
            <p className="max-w-[88%] rounded-2xl rounded-bl-sm border rule bg-paper/40 px-4 py-3 text-[0.88rem] leading-relaxed text-ink/90">
              {t('Your heart line is long and clear on both hands, and it curves a little more on your left.')}
            </p>
            <p className="text-[0.74rem] text-muted">{t('Answers use only this reading')}</p>
          </div>
        </div>
      )
  }
}

function StepText({ i }: { i: number }) {
  const s = HOW_STEPS[i]
  return (
    <div>
      <h3
        className="font-display font-light leading-[1]"
        style={{ fontSize: lang === 'en' ? 'clamp(2.2rem,4.2vw,4.4rem)' : 'calc(clamp(2.2rem,4.2vw,4.4rem) * var(--display-scale, 1))' }}
      >
        {s.title}
      </h3>
      <p className="mt-5 max-w-[30rem] text-[0.98rem] leading-relaxed text-muted">{s.body}</p>
      {s.chips && (
        <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2">
          {s.chips.map((c) => (
            <li key={c.label} className="inline-flex items-center gap-2 text-[0.78rem] text-ink/80">
              {c.status ? <StatusDot status={c.status} /> : <span className="h-px w-3 bg-accent" aria-hidden="true" />}
              {c.status ? STATUS_LABEL[c.status] : c.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * The flight. The six plates hang one behind another down a corridor of night, and scrolling flies the camera through
 * them: each plate comes out of the dark, fills the view, and passes by as the next one comes in. The camera banks
 * towards the plate it is approaching. The step's words change with a soft blur-swap on the far side of the screen.
 */
const GAP = 1500 // px of depth between plates

function Pinned() {
  const root = useRef<HTMLElement>(null)
  const generated = useRef(false)
  const worldEl = useRef<HTMLDivElement>(null)
  const plates = useRef<(HTMLDivElement | null)[]>([])
  const bars = useRef<(HTMLSpanElement | null)[]>([])
  const stages = usePipeline(root)
  const [active, setActive] = useState(0)
  const [live, setLive] = useState(false)
  const n = HOW_STEPS.length

  useGSAP(
    () => {
      const side = (i: number) => (i % 2 === 0 ? 1 : -1)
      const FOCUS = 150 // the plate being read rests this far behind the screen: a touch smaller than life and sharp
      const ease = (u: number) => {
        const k = Math.min(1, Math.max(0, u))
        return k * k * k * (k * (k * 6 - 15) + 10)
      }
      const place = (p: number) => {
        // the scroll runs through the six stops: the camera rests on each plate for a while (so it can be read), then flies to
        // the next. It starts a little way back, so the first plate flies in out of the dark.
        const u = -0.6 + p * (n - 1 + 0.9)
        const c = u < 0 ? u : Math.min(n - 1, Math.floor(u) + ease((u - Math.floor(u) - 0.3) / 0.45))
        const cam = c * GAP - FOCUS
        const near = Math.min(n - 1, Math.max(0, Math.round(c)))
        // how settled on a plate the camera is (1 while resting, 0 halfway between two)
        const settled = 1 - Math.min(1, Math.abs(c - Math.round(c)) * 2)
        // the camera banks a little towards the plate it rests on (turning about the camera, so far plates do not swing)
        const lean = side(near) * settled
        if (worldEl.current) worldEl.current.style.transform = `rotateY(${(-lean * 3).toFixed(2)}deg) translate3d(${(-lean * 3).toFixed(2)}vw, 0, ${cam.toFixed(1)}px)`
        plates.current.forEach((el, i) => {
          if (!el) return
          const d = i * GAP - cam // how far ahead of the camera this plate is (px); FOCUS while it is the one being read
          const off = d - FOCUS
          // plates ahead wait dim in the dark; a plate the camera has passed is gone almost at once (never a blurred wall)
          const o = off >= 0 ? 1 - Math.min(1, Math.max(0, (off - 250) / 2000)) : 1 - Math.min(1, -off / 330)
          el.style.opacity = o.toFixed(3)
          // depth of field: sharp at the resting distance, softer the further from it
          const blur = Math.min(1, Math.max(0, (Math.abs(off) - 110) / 520)) * 6
          el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : 'none'
          el.style.visibility = o < 0.01 ? 'hidden' : 'visible'
        })
        setActive((prev) => (prev === near ? prev : near))
        // each step's bar fills on its own element (not through an inherited CSS variable, which would restyle every plate)
        bars.current.forEach((b, i) => b && (b.style.transform = `scaleX(${Math.min(1, Math.max(0, c + 1 - i)).toFixed(3)})`))
      }
      place(0)
      ScrollTrigger.create({
        trigger: root.current,
        start: 'top top',
        end: () => `+=${window.innerHeight * 5.5}`,
        pin: true,
        scrub: 0.9,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onToggle: (self) => setLive(self.isActive),
        onUpdate: (self) => place(self.progress),
      })
    },
    { scope: root },
  )

  // the words of each step swap with a short blur (out and in at once, like one object changing)
  useGSAP(
    () => {
      gsap.fromTo('.how-text', { opacity: 0, filter: 'blur(8px)', y: 14 }, { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.6, ease: 'expo.out' })
    },
    { scope: root, dependencies: [active] },
  )

  // when the camera reaches the reader's plate, its card resolves out of soft points of light, row by row, as if being
  // written; once per visit
  useEffect(() => {
    if (active !== 4 || generated.current) return
    const rows = plates.current[4]?.querySelectorAll('.rc-in')
    if (!rows?.length) return
    generated.current = true
    const tw = gsap.fromTo(
      rows,
      { opacity: 0, filter: 'blur(6px)', y: 10 },
      { opacity: 1, filter: 'blur(0px)', y: 0, duration: 0.7, ease: 'expo.out', stagger: { each: 0.12, ease: 'power1.in' }, clearProps: 'filter,transform' },
    )
    return () => {
      tw.progress(1)
    }
  }, [active])

  const textRight = active % 2 === 0
  return (
    <section id="how" ref={root} aria-labelledby="how-title" className="how-pinned relative z-[2] h-[100svh] overflow-hidden">
      {/* the corridor */}
      <div className="absolute inset-0 [perspective:1100px] [perspective-origin:50%_45%]" aria-hidden="true">
        <div ref={worldEl} className="absolute inset-0 [transform-style:preserve-3d] will-change-transform">
          {HOW_STEPS.map((s, i) => (
            <div
              key={s.n}
              ref={(el) => {
                plates.current[i] = el
              }}
              className="absolute left-1/2 top-1/2 h-[min(64svh,40rem)] w-[min(52vw,34rem)] max-md:top-[34%] max-md:h-[42svh] max-md:w-[74vw]"
              style={{
                transform: `translate(-50%, -50%) translate3d(${(i % 2 === 0 ? 1 : -1) * 15}vw, ${(i % 3) - 1}vh, ${-i * GAP}px) rotateY(${(i % 2 === 0 ? -1 : 1) * 12}deg)`,
              }}
            >
              <div className="ticks relative h-full w-full overflow-hidden rounded-2xl border border-ink/15 bg-surface shadow-[0_40px_120px_-40px_var(--accent)]">
                <Plate step={i} stages={stages} live={live && active === 2 && i === 2} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* the words and the HUD */}
      <div className="pointer-events-none relative z-10 mx-auto flex h-full max-w-[92rem] flex-col px-5 pb-8 pt-24 md:px-10 lg:px-14">
        <div className="flex items-baseline justify-between">
          <h2 id="how-title" className="sr-only">
            {t('How it works')}
          </h2>
          <p className="text-[0.78rem] text-muted">{t('Sample palm, drawn for illustration')}</p>
          <p className="font-mono text-[0.78rem] tabular" aria-hidden="true">
            <span className="text-gold-ink">{String(active + 1).padStart(2, '0')}</span>
            <span className="text-muted"> / {String(n).padStart(2, '0')}</span>
          </p>
        </div>
        <div className={`how-text mt-auto max-w-[30rem] md:mb-16 ${textRight ? 'md:mr-auto' : 'md:ml-auto md:mr-14 md:text-right'} max-md:rounded-2xl max-md:bg-paper/80 max-md:p-5 max-md:backdrop-blur-md`}>
          <StepText i={active} />
        </div>
        <ol className="mt-6 hidden grid-cols-6 gap-3 md:grid" aria-label={t('Progress through the six steps')}>
          {HOW_STEPS.map((s, i) => (
            <li key={s.n} aria-current={i === active ? 'step' : undefined} className="flex flex-col gap-2">
              <span className="relative block h-px w-full overflow-hidden bg-ink/15">
                <span
                  ref={(el) => {
                    bars.current[i] = el
                  }}
                  className="absolute inset-0 origin-left scale-x-0 bg-gold-ink"
                />
              </span>
              <span className={`truncate text-[0.74rem] transition-colors duration-500 ${i === active ? 'text-ink' : 'text-muted/70'}`}>{s.title}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Plain() {
  const root = useRef<HTMLElement>(null)
  const stages = usePipeline(root)
  return (
    <section id="how" ref={root} aria-labelledby="how-title" className="relative z-[2] px-5 py-[14svh] md:px-10 lg:px-14">
      <div className="mx-auto max-w-[92rem]">
        <h2 id="how-title" className="border-b rule pb-3 text-[0.82rem] text-muted">
          {t('How it works')}
        </h2>
        <ol className="mt-12 flex flex-col gap-20">
          {HOW_STEPS.map((s, i) => (
            <li key={s.n} className="grid gap-8 md:grid-cols-2 md:gap-14">
              <StepText i={i} />
              <div className="ticks relative aspect-[4/5] border rule bg-surface">
                <div className="absolute inset-0 overflow-hidden">
                  <Plate step={i} stages={stages} live={false} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

export default function HowItWorks() {
  const [still] = useState(reduced)
  return still ? <Plain /> : <Pinned />
}
