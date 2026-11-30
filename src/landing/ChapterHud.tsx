import { useEffect, useState } from 'react'
import { BRAND } from '../brand'
import { goTo } from './goTo'
import { t } from '../i18n'

const CHAPTERS: { id: string; label: string }[] = [
  { id: 'hero', label: BRAND.short },
  { id: 'closer', label: t('Come a little closer.') },
  { id: 'how', label: t('How it works') },
  { id: 'lines', label: t('Five lines.') },
  { id: 'demo', label: t('Processing step') },
  { id: 'ask', label: t('Ask anything.') },
  { id: 'lock', label: t('Palm lock') },
  { id: 'cta', label: t('Begin as a guest') },
  { id: 'privacy', label: t('Privacy') },
  { id: 'faq', label: t('FAQ') },
]

/**
 * The chapter strip on the right edge, like the level map of a game: one mark per chapter, the current one lit with its
 * name beside it, and a thread that fills as the page plays. Each mark jumps to its chapter. Wide screens only.
 */
export default function ChapterHud() {
  const [active, setActive] = useState(0)

  // the current chapter is the last one whose top has passed the middle of the window (read from the layout itself, so
  // pinned chapters, which hold still while they play, count correctly)
  useEffect(() => {
    let raf = 0
    const check = () => {
      raf = 0
      const mid = window.innerHeight * 0.55
      let idx = 0
      CHAPTERS.forEach((c, i) => {
        const el = document.getElementById(c.id)
        if (el && el.getBoundingClientRect().top <= mid) idx = i
      })
      setActive((prev) => (prev === idx ? prev : idx))
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [])

  return (
    <nav aria-label={t('Page sections')} className="chapter-hud fixed right-4 top-1/2 z-30 hidden -translate-y-1/2 lg:block xl:right-6">
      <ol className="relative flex flex-col items-end gap-1.5">
        <span aria-hidden="true" className="absolute right-[11px] top-3 bottom-3 w-px bg-ink/12" />
        <span
          aria-hidden="true"
          className="absolute right-[11px] top-3 bottom-3 w-px origin-top bg-gold-ink transition-transform duration-700 ease-[var(--ease-out-expo)]"
          style={{ transform: `scaleY(${active / (CHAPTERS.length - 1)})` }}
        />
        {CHAPTERS.map((c, i) => {
          const on = i === active
          return (
            <li key={c.id}>
              <a
                href={`#${c.id}`}
                onClick={goTo(c.id)}
                aria-current={on ? 'step' : undefined}
                className="group relative flex h-6 items-center justify-end gap-3 pr-0"
              >
                <span
                  className={`whitespace-nowrap rounded-full bg-paper/70 px-2.5 py-0.5 text-[0.74rem] backdrop-blur transition-[opacity,transform] duration-500 ease-[var(--ease-out-expo)] ${
                    on ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-2 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100'
                  }`}
                >
                  {c.label}
                </span>
                <span className="relative grid h-6 w-6 place-items-center">
                  <span
                    className={`block rounded-full transition-[transform,background-color,box-shadow] duration-500 ease-[var(--ease-out-expo)] ${
                      on ? 'h-2.5 w-2.5 bg-gold-ink shadow-[0_0_14px_var(--gold-ink)]' : i < active ? 'h-1.5 w-1.5 bg-gold-ink/70' : 'h-1.5 w-1.5 bg-ink/35 group-hover:bg-ink'
                    }`}
                  />
                </span>
              </a>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
