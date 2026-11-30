// Types for the transitions.dev "UI generation" runtime (plain JavaScript, copied unchanged from the skill).
export type GenerateOptions = {
  variant?: 'ui' | 'text' | 'small-text' | 'image' | 'auto'
  mode?: 'skeleton' | 'skeleton-texts'
  delay?: number
  duration?: number
  [key: string]: unknown
}
export type GenerateRun = { finished: Promise<void>; cancel: () => void }
export function generate(el: Element, options?: GenerateOptions): GenerateRun
export function auto(root?: ParentNode): void
