import { useEffect, useState, type RefObject } from 'react'
import { drawDemoPalm } from '../lib/demoPalm'
import { runPipeline, type PipelineStages } from '../lib/stageFilters'

// The sample palm and its six processing stages are made once per visit and shared by every section that shows them.
let cache: PipelineStages | null = null
const waiting = new Set<(s: PipelineStages) => void>()
let started = false

function start() {
  if (started) return
  started = true
  // a cool, dark tabletop to sit in the night palette
  window.setTimeout(() => {
    cache = runPipeline(drawDemoPalm(520, 660, ['#3a3631', '#141312']))
    waiting.forEach((fn) => fn(cache!))
    waiting.clear()
  }, 30)
}

/** The sample palm's stages, made when `near` (a section) comes within a screen or so of the window. */
export function usePipeline(near: RefObject<HTMLElement | null>): PipelineStages | null {
  const [stages, setStages] = useState<PipelineStages | null>(cache)
  useEffect(() => {
    if (cache) return
    const el = near.current
    if (!el) return
    waiting.add(setStages)
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return
        io.disconnect()
        start()
      },
      { rootMargin: '900px 0px' },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      waiting.delete(setStages)
    }
  }, [near])
  return stages
}
