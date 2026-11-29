import { useEffect } from 'react'

/**
 * Reveal-on-scroll for the shared card/header surfaces.
 *
 * The hidden state lives in CSS behind `.scroll-motion-ready`, which this hook
 * only adds when IntersectionObserver exists and motion is allowed. That makes
 * the effect progressive: if JS never runs, or the user prefers reduced motion,
 * every element stays visible and readable.
 *
 * A MutationObserver re-scans after async data lands, so tables and card grids
 * that mount after the route arrives reveal correctly too.
 */
export function useScrollReveal(): void {
  useEffect(() => {
    const root = document.documentElement
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const appReduced = root.dataset.reduceMotion === 'true'

    if (prefersReduced || appReduced || !('IntersectionObserver' in window)) {
      root.classList.remove('scroll-motion-ready')
      return
    }

    root.classList.add('scroll-motion-ready')

    const seen = new WeakSet<Element>()
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px -6% 0px' },
    )

    let frame = 0
    const scan = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        document.querySelectorAll<HTMLElement>('.scroll-reveal:not(.is-visible)').forEach((el) => {
          if (seen.has(el)) return
          seen.add(el)
          observer.observe(el)
        })
      })
    }

    scan()
    const mutations = new MutationObserver(scan)
    mutations.observe(document.body, { childList: true, subtree: true })

    return () => {
      cancelAnimationFrame(frame)
      mutations.disconnect()
      observer.disconnect()
      root.classList.remove('scroll-motion-ready')
    }
  }, [])
}
