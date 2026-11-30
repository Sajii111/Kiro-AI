import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import { useGSAP } from '@gsap/react'
import { lenis, useSmoothScroll } from '../lib/smoothScroll'
import { afterVeil } from '../lib/veil'
import { setLoad } from '../lib/loading'
import { useUi } from '../state/ui'
import Hero from '../landing/Hero'
import HowItWorks from '../landing/HowItWorks'
import { Disclaimer, Faq, Footer, Privacy } from '../landing/Info'
import LandingHeader from '../landing/LandingHeader'
import Preloader from '../landing/Preloader'
import ProcessingDemo from '../landing/ProcessingDemo'
import { night, reel } from '../landing/night/state'
import { world } from '../landing/scene/state'
import '../vendor/tdev-generation/ui-generation.css'
import '../vendor/tdev-generation/text-image-generation.css'
import ChapterHud from '../landing/ChapterHud'
import { scrollVel } from '../lib/smoothScroll'
import { ChatChapter, FinalCta, LinesRing, LockChapter, Manifesto, Marquee } from '../landing/Sections'
import { t } from '../i18n'

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP)

// The night scene (three.js) is a big chunk, so it loads separately while the preloader is showing.
const NightScene = lazy(() => import('../landing/night/NightScene'))

const hasWebGL = () => {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

export default function Landing() {
  const { entered, enter } = useUi()
  const [gateGone, setGateGone] = useState(entered) // already inside in this tab: no preloader
  const [paused, setPaused] = useState(false)
  const [webgl] = useState(() => {
    night.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    night.narrow = window.matchMedia('(max-width: 767px)').matches
    const ok = hasWebGL()
    night.reel = ok && !night.reduced
    if (!ok) setLoad('scene', 1)
    // the opening film plays once per tab, after the preloader (not with "reduce motion", and not without WebGL)
    night.intro = !entered && ok && !night.reduced ? 0 : 1
    return ok
  })
  // the opening film is playing (the hero waits for it)
  const [filming, setFilming] = useState(false)
  const film = useRef<gsap.core.Tween | null>(null)
  const [heroGo, setHeroGo] = useState(entered)
  const root = useRef<HTMLDivElement>(null)

  useSmoothScroll()

  // While the preloader is up, and while the opening film plays, the page cannot scroll.
  const locked = !gateGone || filming
  useEffect(() => {
    document.documentElement.style.overflow = locked ? 'hidden' : ''
    if (locked) lenis?.stop()
    else lenis?.start()
  }, [locked])
  useEffect(() => {
    if (!gateGone) return
    const id = requestAnimationFrame(() => ScrollTrigger.refresh())
    return () => cancelAnimationFrame(id)
  }, [gateGone])
  useEffect(
    () => () => {
      document.documentElement.style.overflow = ''
      night.holdTarget = 0
      night.hold = 0
      night.p = 0
      night.leave = 0
    },
    [],
  )

  // the pointer leans the moon a little (mouse only)
  useEffect(() => {
    const onPointer = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      night.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      night.pointer.y = -((e.clientY / window.innerHeight) * 2 - 1)
      world.pointer.x = night.pointer.x
      world.pointer.y = night.pointer.y
    }
    window.addEventListener('pointermove', onPointer, { passive: true })
    void document.fonts.ready.then(() => ScrollTrigger.refresh())
    return () => window.removeEventListener('pointermove', onPointer)
  }, [])

  // The hero is a film. It is pinned for several screens and the scroll bar is its play-head (reel() in night/state.ts says
  // what happens when): the headline flies past, the five lines are read one by one, the camera dives into the palm. The
  // night fades out at the very end of the dive, and stops drawing once it is gone. With "reduce motion" (or no WebGL) there
  // is no film: the hero is an ordinary screen that the night fades out of as it scrolls away.
  useGSAP(
    () => {
      const fade = (k: number, hidden: boolean) => {
        const canvas = document.querySelector<HTMLElement>('.night-canvas')
        if (!canvas) return
        canvas.style.opacity = String(1 - k * k * (3 - 2 * k))
        canvas.style.visibility = hidden ? 'hidden' : ''
      }
      if (night.reel) {
        ScrollTrigger.create({
          trigger: '#hero',
          start: 'top top',
          end: () => `+=${Math.round(window.innerHeight * (window.innerWidth < 768 ? 5.6 : 6.8))}`,
          pin: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          // the hero sits above the other pins: it must lay out first even though its trigger is made after theirs
          refreshPriority: 10,
          onUpdate: (self) => {
            night.p = self.progress
            const b = reel(self.progress)
            night.leave = b.dive
            setPaused(self.progress >= 0.999)
            fade(Math.min(1, Math.max(0, (b.dive - 0.8) / 0.2)), self.progress >= 0.999)
          },
        })
        return
      }
      ScrollTrigger.create({
        trigger: '#hero',
        start: 'top top',
        end: 'bottom 20%',
        onUpdate: (self) => {
          night.leave = 0
          setPaused(self.progress >= 0.999)
          fade(Math.min(1, Math.max(0, (self.progress - 0.5) / 0.42)), self.progress >= 0.999)
        },
      })
    },
    { scope: root },
  )

  // The hero introduces itself as the film settles (or, with no film, as the page opens). The headline is the lead: it is
  // traced in star dots, glyph by glyph, then inked (transitions.dev's text generation). The line under it and the buttons
  // follow it in (support, overlapping), the hold control and the note only fade (decoration).
  useGSAP(
    () => {
      if (!heroGo || night.reduced) return
      let cancelled = false
      let run: { cancel: () => void } | null = null
      const tl = gsap.timeline({ paused: true })
      tl.from('.header-band', { opacity: 0, duration: 1.2, ease: 'power2.out' }, 0)
        .from('.hero-sub', { opacity: 0, y: 14, duration: 1, ease: 'expo.out' }, 1.0)
        .from('.hero-cta', { opacity: 0, y: 10, duration: 1, ease: 'expo.out' }, 1.15)
        .from('.hero-hold, .hero-meta', { opacity: 0, duration: 1.2, ease: 'power2.out' }, 1.4)
      const title = document.querySelector<HTMLElement>('.hero-title')
      const stop = afterVeil(() => {
        tl.play()
        if (!title) return
        void document.fonts.ready.then(async () => {
          if (cancelled) return
          try {
            const { generate } = await import('../vendor/tdev-generation/ui-generation.js')
            if (cancelled) return
            run = generate(title, { variant: 'text', duration: 2600, fadeBy: 'character' })
          } finally {
            title.classList.remove('gen-wait')
          }
        })
      })
      return () => {
        cancelled = true
        stop()
        run?.cancel()
      }
    },
    { scope: root, dependencies: [heroGo] },
  )

  // The page plays like a film rather than scrolling like a document: each chapter, as it leaves, sinks back into the
  // night (smaller and dimmer) while the next one comes up over it; the line names in the marquee lean with the speed of
  // the scroll; the closing headline rises letter by letter with the scroll; the questions slide in one after another.
  useGSAP(
    () => {
      if (night.reduced) return
      ;['closer', 'demo', 'ask', 'lock', 'cta', 'privacy'].forEach((id) => {
        const el = document.getElementById(id)
        if (!el) return
        gsap.to(el, {
          scale: 0.9,
          opacity: 0.12,
          yPercent: -4,
          transformOrigin: '50% 100%',
          ease: 'none',
          scrollTrigger: { trigger: el, start: 'bottom 80%', end: 'bottom top', scrub: true },
        })
      })
      const cta = document.querySelector('#cta-title')
      if (cta) {
        const split = SplitText.create(cta, { type: 'chars,words', mask: 'words' })
        gsap.from(split.chars, {
          yPercent: 110,
          rotate: 4,
          ease: 'none',
          stagger: { each: 0.04, ease: 'power2.in' },
          scrollTrigger: { trigger: cta, start: 'top 92%', end: 'top 45%', scrub: 0.6 },
        })
      }
      gsap.utils.toArray<HTMLElement>('#ask li').forEach((li, i) => {
        gsap.from(li, {
          xPercent: 18 + i * 8,
          opacity: 0,
          ease: 'none',
          scrollTrigger: { trigger: li, start: 'top 95%', end: 'top 65%', scrub: 0.6 },
        })
      })
      // the marquee leans with the speed of the scroll
      const marquee = document.querySelector<HTMLElement>('.marquee')
      const lean = () => {
        if (marquee) marquee.style.transform = `skewX(${Math.max(-12, Math.min(12, -scrollVel.value * 0.6)).toFixed(2)}deg)`
      }
      gsap.ticker.add(lean)
      return () => gsap.ticker.remove(lean)
    },
    { scope: root },
  )

  /**
   * The opening film: about seven seconds of the night scene (stars rushing past, the hand drawn as a constellation,
   * the constellation settling into the rising moon). The headline comes in as it settles. Skip (or Esc) plays the rest
   * five times as fast; nothing is cut.
   */
  const playFilm = () => {
    if (night.intro >= 1) {
      setHeroGo(true)
      return
    }
    setFilming(true)
    let told = false
    film.current = gsap.to(night, {
      intro: 1,
      duration: 7.6,
      ease: 'power1.inOut',
      onUpdate: () => {
        if (!told && night.intro > 0.84) {
          told = true
          setHeroGo(true)
        }
      },
      onComplete: () => {
        setFilming(false)
        film.current = null
      },
    })
  }
  const skipFilm = () => film.current?.timeScale(5)
  useEffect(() => {
    if (!filming) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && skipFilm()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [filming])
  useEffect(
    () => () => {
      film.current?.kill()
      night.intro = 1
    },
    [],
  )

  return (
    <div ref={root} className={heroGo ? undefined : 'intro-hold'}>
      {!gateGone && (
        <Preloader
          onReveal={() => {
            enter()
            playFilm()
          }}
          onDone={() => setGateGone(true)}
        />
      )}

      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        {t('Skip to content')}
      </a>
      <LandingHeader inert={!entered} />
      {heroGo && <ChapterHud />}

      {filming && (
        <button type="button" className="skip-button" onClick={skipFilm}>
          {t('Skip')}
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l4 4-4 4M8 3l4 4-4 4" />
          </svg>
        </button>
      )}

      {webgl && (
        <Suspense fallback={null}>
          <NightScene paused={paused} />
        </Suspense>
      )}

      <div inert={!entered}>
        <main id="main" className="relative">
          <Hero />
          <Marquee />
          <Manifesto />
          <HowItWorks />
          <LinesRing />
          <ProcessingDemo />
          <ChatChapter />
          <LockChapter />
          <FinalCta />
          <Privacy />
          <Disclaimer />
          <Faq />
        </main>
        <Footer />
      </div>
    </div>
  )
}
