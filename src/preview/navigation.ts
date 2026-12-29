import { useMemo, useSyncExternalStore } from 'react'

// Stands in for next/navigation on the test copy, which is one static page without a server.
// The shop address lives in memory and in history.state, so the phone's Back button still works.
let address = '/'
const listeners = new Set<() => void>()
const show = (next: string) => { address = next; listeners.forEach((listener) => listener()) }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const useAddress = () => useSyncExternalStore(subscribe, () => address)

if (typeof window !== 'undefined') {
  try {
    window.history.scrollRestoration = 'manual'
    window.history.replaceState({ address }, '')
  } catch { /* history is off limits in some viewers; links still work */ }
  window.addEventListener('popstate', (event) => { show((event.state as { address?: string } | null)?.address ?? '/'); window.scrollTo(0, 0) })
}

export function navigate(next: string, { replace = false, scroll = true } = {}) {
  try { window.history[replace ? 'replaceState' : 'pushState']({ address: next }, '') } catch { /* see above */ }
  show(next)
  if (scroll) window.scrollTo(0, 0)
}

const router = {
  push: (href: string) => navigate(href),
  refresh: () => undefined,
  replace: (href: string, options?: { scroll?: boolean }) => navigate(href, { replace: true, ...options }),
}
export const useRouter = () => router
export const usePathname = () => useAddress().split('?')[0]!
export function useSearchParams() {
  const query = useAddress().split('?')[1] ?? ''
  return useMemo(() => new URLSearchParams(query), [query])
}
