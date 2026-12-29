'use client'

import { useLayoutEffect } from 'react'

const mark = "document.documentElement.setAttribute('data-admin','')"

/**
 * Marks <html> while an admin page is open, so the storefront's colours stay off it. The script does it before
 * the first paint, the effect when arriving from another page. A CSS :has() could tell too, but then every
 * change on a shop page restyles all of it, which phones feel as stutter.
 */
export function AdminPageMark() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-admin', '')
    return () => document.documentElement.removeAttribute('data-admin')
  }, [])
  return <script dangerouslySetInnerHTML={{ __html: mark }} />
}
