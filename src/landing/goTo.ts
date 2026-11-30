import type { MouseEvent } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { lenis } from '../lib/smoothScroll'

/** Smooth-scroll to a section. A pinned section is reached at the start of its pin, not at its moved position. */
export function goTo(id: string) {
  return (e: MouseEvent) => {
    e.preventDefault()
    const el = document.getElementById(id)
    if (!el) return
    const pin = ScrollTrigger.getAll().find((st) => st.trigger === el && st.pin)
    const y = pin ? pin.start : el.getBoundingClientRect().top + window.scrollY - 12
    if (lenis) lenis.scrollTo(y, { duration: 1.6 })
    else window.scrollTo({ top: y, behavior: 'smooth' })
    // a keyboard press (no pointer, so detail 0) also moves focus, so the next Tab carries on from the section reached
    if (e.detail === 0) {
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1')
      el.focus({ preventScroll: true })
    }
  }
}
