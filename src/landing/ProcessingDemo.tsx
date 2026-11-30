import { useRef, useState } from 'react'
import CanvasView from '../components/CanvasView'
import CompareSlider from '../components/CompareSlider'
import { STAGES, type Stage } from './content'
import { usePipeline } from './usePipeline'
import { lang, t } from '../i18n'

/**
 * A hands-on version of the processing stage. A sample palm is drawn in the browser and run through the same six classic
 * steps the server uses, so a visitor can drag between the original and each result. It is an illustration (no real
 * person's hand, and the real pipeline is OpenCV on the backend).
 */
export default function ProcessingDemo() {
  const root = useRef<HTMLElement>(null)
  const stages = usePipeline(root)
  const [active, setActive] = useState<Stage['key']>('contrast')
  const stage = STAGES.find((s) => s.key === active) ?? STAGES[0]

  return (
    <section id="demo" ref={root} aria-labelledby="demo-title" className="relative z-[2] px-5 py-[16svh] md:px-10 lg:px-14">
      <div className="mx-auto grid max-w-[92rem] gap-12 lg:grid-cols-[minmax(0,28rem)_1fr] lg:gap-20">
        <div>
          <div className="ticks">
            {stages ? (
              <CompareSlider
                aspect="441 / 560"
                beforeLabel={t('Original')}
                afterLabel={stage.label}
                before={<CanvasView source={stages.original} />}
                after={<CanvasView source={stages[active]} />}
              />
            ) : (
              <div className="w-full animate-pulse bg-ink/5" style={{ aspectRatio: '441 / 560' }} role="status">
                <span className="sr-only">{t('Preparing the sample photo')}</span>
              </div>
            )}
          </div>
          <p className="mt-4 text-[0.78rem] leading-relaxed text-muted">
            {t('A sample hand drawn in your browser to illustrate each step. The real processing runs in OpenCV on the server, on your own photos.')}
          </p>
        </div>

        <div className="flex flex-col">
          <h2
            id="demo-title"
            className="font-display font-light leading-[0.98]"
            style={{ fontSize: lang === 'en' ? 'clamp(2.6rem,5.6vw,5.8rem)' : 'calc(clamp(2.6rem,5.6vw,5.8rem) * var(--display-scale, 1))' }}
          >
            {t('Watch a photo turn into evidence.')}
          </h2>
          <p className="mt-6 max-w-[32rem] text-[1rem] text-muted">{t('Drag the handle across the picture, then pick a step to see what it adds.')}</p>

          <div role="group" aria-label={t('Processing step')} className="mt-10 flex flex-col border-t rule">
            {STAGES.map((s, i) => {
              const on = s.key === active
              return (
                <button
                  key={s.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setActive(s.key)}
                  className={`group border-b rule py-4 text-left transition-colors duration-500 ${on ? '' : 'hover:bg-ink/[0.03]'}`}
                >
                  <span className="flex items-baseline gap-5">
                    <span className={`font-mono text-[0.68rem] tabular ${on ? 'text-accent-ink' : 'text-muted'}`}>0{i + 1}</span>
                    <span className={`font-display text-[1.6rem] font-light leading-none transition-colors ${on ? 'text-ink' : 'text-ink/55 group-hover:text-ink'}`}>
                      {s.label}
                    </span>
                  </span>
                  <span
                    className={`grid transition-[grid-template-rows] duration-500 ease-[var(--ease-out-expo)] ${on ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                  >
                    <span className="overflow-hidden">
                      <span className="block max-w-[36rem] pl-[2.6rem] pt-3 text-[0.9rem] text-muted">{s.body}</span>
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
