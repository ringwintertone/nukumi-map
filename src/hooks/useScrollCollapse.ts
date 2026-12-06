import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

const DOWN_THRESHOLD = 18
const UP_THRESHOLD = 10

/**
 * Collapse chrome when the user scrolls a pane downward; expand on scroll up.
 * Also exposes a manual toggle for a clear affordance.
 */
export function useScrollCollapse(
  paneRef: RefObject<HTMLElement | null>,
  enabled = true,
) {
  const [collapsedState, setCollapsed] = useState(false)
  const collapsed = enabled ? collapsedState : false
  const lastY = useRef(0)
  const ticking = useRef(false)

  useEffect(() => {
    if (!enabled) return
    const el = paneRef.current
    if (!el) return

    lastY.current = el.scrollTop

    const onScroll = () => {
      if (ticking.current) return
      ticking.current = true
      requestAnimationFrame(() => {
        const y = el.scrollTop
        const delta = y - lastY.current
        if (y <= 8) {
          setCollapsed(false)
        } else if (delta > DOWN_THRESHOLD) {
          setCollapsed(true)
        } else if (delta < -UP_THRESHOLD) {
          setCollapsed(false)
        }
        lastY.current = y
        ticking.current = false
      })
    }

    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [paneRef, enabled])

  const expand = useCallback(() => setCollapsed(false), [])
  const collapse = useCallback(() => setCollapsed(true), [])
  const toggle = useCallback(() => setCollapsed((v) => !v), [])

  return { collapsed, expand, collapse, toggle, setCollapsed }
}
