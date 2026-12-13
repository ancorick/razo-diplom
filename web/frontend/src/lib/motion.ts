/**
 * Page-wide motion helpers, installed once by the layout.
 *
 * - Pointer effects: an element with `data-fx="spot"` gets a light that follows
 *   the cursor; `data-fx="tilt spot"` also tilts towards it. One delegated
 *   listener, one rAF per frame, mouse only.
 * - Reveal: elements with `.reveal` fade and rise in the first time they enter
 *   the viewport; siblings entering together are staggered by 40 ms.
 *
 * With reduced motion the CSS tokens zero the distances and durations, so both
 * become instant without extra checks here.
 */

const TILT_MAX = 6
const TILT_MAX_LARGE = 3.5

export function installPointerFx(): () => void {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return () => {}
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let target: HTMLElement | null = null
  let x = 0
  let y = 0
  let raf = 0

  function reset(el: HTMLElement) {
    el.removeAttribute('data-fx-active')
    el.style.removeProperty('--rx')
    el.style.removeProperty('--ry')
  }

  function apply() {
    raf = 0
    if (!target) return
    const rect = target.getBoundingClientRect()
    const px = Math.min(1, Math.max(0, (x - rect.left) / rect.width))
    const py = Math.min(1, Math.max(0, (y - rect.top) / rect.height))
    target.style.setProperty('--spot-x', `${(px * 100).toFixed(1)}%`)
    target.style.setProperty('--spot-y', `${(py * 100).toFixed(1)}%`)
    if (!reduce.matches && target.dataset.fx?.includes('tilt')) {
      // big cards tilt less: the same angle moves their far edge much more
      const max = rect.width > 420 ? TILT_MAX_LARGE : TILT_MAX
      target.style.setProperty('--rx', `${((0.5 - py) * 2 * max).toFixed(2)}deg`)
      target.style.setProperty('--ry', `${((px - 0.5) * 2 * max).toFixed(2)}deg`)
    }
  }

  function onMove(e: PointerEvent) {
    if (e.pointerType !== 'mouse') return
    const el = (e.target as Element | null)?.closest<HTMLElement>('[data-fx]') ?? null
    if (target && target !== el) reset(target)
    target = el
    if (!el) return
    el.setAttribute('data-fx-active', '')
    x = e.clientX
    y = e.clientY
    if (!raf) raf = requestAnimationFrame(apply)
  }

  function onLeave() {
    if (target) reset(target)
    target = null
  }

  document.addEventListener('pointermove', onMove, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  window.addEventListener('blur', onLeave)
  return () => {
    cancelAnimationFrame(raf)
    onLeave()
    document.removeEventListener('pointermove', onMove)
    document.documentElement.removeEventListener('pointerleave', onLeave)
    window.removeEventListener('blur', onLeave)
  }
}

export function installReveal(root: HTMLElement): () => void {
  if (!('IntersectionObserver' in window)) return () => {}
  document.documentElement.classList.add('js-reveal')

  const io = new IntersectionObserver(
    (entries) => {
      let i = 0
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const el = entry.target as HTMLElement
        const index = Math.min(i++, 8)
        el.style.setProperty('--i', String(index))
        el.classList.add('is-in')
        io.unobserve(el)
        // once in place, drop the reveal styles so hover transitions are not delayed
        window.setTimeout(() => {
          el.classList.remove('reveal', 'is-in')
          el.style.removeProperty('--i')
        }, 450 + index * 40)
      }
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
  )

  const watch = (node: ParentNode) => node.querySelectorAll<HTMLElement>('.reveal:not(.is-in)').forEach((el) => io.observe(el))
  watch(root)
  const mo = new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach((n) => n instanceof HTMLElement && (n.matches('.reveal:not(.is-in)') ? io.observe(n) : watch(n)))
  })
  mo.observe(root, { childList: true, subtree: true })

  return () => {
    io.disconnect()
    mo.disconnect()
    document.documentElement.classList.remove('js-reveal')
  }
}
