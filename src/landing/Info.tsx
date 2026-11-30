import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BRAND } from '../brand'
import { goTo } from './goTo'
import { FAQ, PRIVACY } from './content'
import { lang, t } from '../i18n'

// The calm part of the page: privacy as a ledger, the note on palmistry, the questions and the footer.

const big = (en: string) => ({ fontSize: lang === 'en' ? en : `calc(${en} * var(--display-scale, 1))` })

export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="relative z-[2] px-5 py-[16svh] md:px-10 lg:px-14">
      <div className="mx-auto max-w-[92rem]">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-20">
          <h2 id="privacy-title" className="font-display font-light leading-[0.98] lg:sticky lg:top-28 lg:self-start" style={big('clamp(2.8rem,6vw,6.2rem)')}>
            {t('Your palms stay yours.')}
          </h2>
          <ul className="border-t rule">
            {PRIVACY.map((p) => (
              <li key={p.title} className="grid gap-2 border-b rule py-7 md:grid-cols-[minmax(0,15rem)_1fr] md:gap-10">
                <h3 className="font-display text-[1.55rem] font-light leading-[1.02]">{p.title}</h3>
                <p className="max-w-[38rem] text-muted">{p.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}

export function Disclaimer() {
  return (
    <section id="disclaimer" aria-labelledby="disclaimer-title" className="relative z-[2] px-5 pb-[12svh] md:px-10 lg:px-14">
      <div className="ticks mx-auto max-w-[92rem] border rule bg-surface px-6 py-12 md:px-14 md:py-16">
        <h2 id="disclaimer-title" className="max-w-[56rem] font-display font-light leading-[1]" style={big('clamp(2.2rem,4.4vw,4.4rem)')}>
          {t('Palmistry is an old art, not a science.')}
        </h2>
        <p className="mt-7 max-w-[52rem] text-[1rem] leading-relaxed text-muted">
          {t(
            'Your reading speaks like a fortune teller, and a fortune is a story, not a promise. Palmistry is not a scientifically validated way to know your future, your health, your wealth or the people in your life, so take what you read as something to enjoy and to think about, never as fact, and never as medical, financial, employment or relationship advice. When a line is unclear or missing, we say so rather than guess.',
          )}
        </p>
      </div>
    </section>
  )
}

export function Faq() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" aria-labelledby="faq-title" className="relative z-[2] px-5 py-[14svh] md:px-10 lg:px-14">
      <div className="mx-auto grid max-w-[92rem] gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] lg:gap-20">
        <h2 id="faq-title" className="font-display font-light leading-[0.98] lg:sticky lg:top-28 lg:self-start" style={big('clamp(2.8rem,6vw,6.2rem)')}>
          {t('Good questions.')}
        </h2>
        <ul className="border-b rule">
          {FAQ.map((f, i) => {
            const isOpen = open === i
            return (
              <li key={f.q} className="border-t rule">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`faq-panel-${i}`}
                    id={`faq-button-${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="group flex w-full items-start justify-between gap-6 py-6 text-left"
                  >
                    <span className="text-[1.12rem] font-medium leading-snug md:text-[1.25rem]">{f.q}</span>
                    <span aria-hidden="true" className="relative mt-2 h-3 w-3 shrink-0">
                      <span className="absolute left-0 top-1/2 h-px w-3 bg-accent-ink" />
                      <span
                        className={`absolute left-1/2 top-0 h-3 w-px bg-accent-ink transition-transform duration-500 ease-[var(--ease-out-expo)] ${isOpen ? 'scale-y-0' : ''}`}
                      />
                    </span>
                  </button>
                </h3>
                <div
                  id={`faq-panel-${i}`}
                  role="region"
                  aria-labelledby={`faq-button-${i}`}
                  className={`grid transition-[grid-template-rows] duration-500 ease-[var(--ease-out-expo)] ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                >
                  <div className="overflow-hidden">
                    <p className="max-w-[44rem] pb-7 leading-relaxed text-muted">{f.a}</p>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="relative z-[2] overflow-hidden border-t rule bg-paper/70 px-5 pt-16 md:px-10 lg:px-14">
      <div className="mx-auto max-w-[92rem]">
        <div className="grid gap-10 md:grid-cols-[1fr_auto] md:items-end">
          <p className="max-w-[26rem] text-[1.05rem] leading-snug">{t('Your palms, read like a fortune teller reads them. A story, not a promise.')}</p>
          <nav aria-label={t('Footer')} className="flex flex-wrap gap-x-8 gap-y-3 text-[0.82rem]">
            <Link to="/start" className="hover:text-accent-ink">
              {t('Begin as a guest')}
            </Link>
            <Link to="/signin" className="hover:text-accent-ink">
              {t('Sign in')}
            </Link>
            <a href="#how" onClick={goTo('how')} className="hover:text-accent-ink">
              {t('How it works')}
            </a>
            <a href="#privacy" onClick={goTo('privacy')} className="hover:text-accent-ink">
              {t('Privacy')}
            </a>
            <a href="#faq" onClick={goTo('faq')} className="hover:text-accent-ink">
              {t('FAQ')}
            </a>
          </nav>
        </div>
        <p className="mt-10 max-w-[48rem] text-[0.78rem] leading-relaxed text-muted">
          {t(
            'Palmistry is an old art, not a scientifically validated method. A reading is a story about who you may become, never a promise, and never medical, financial or relationship advice.',
          )}
        </p>
      </div>
      <div aria-hidden="true" className="-mb-[0.12em] mt-8 select-none text-center font-display text-[clamp(8rem,30vw,30rem)] font-light italic leading-[0.8] tracking-[-0.04em] text-ink">
        {BRAND.short}
      </div>
    </footer>
  )
}
