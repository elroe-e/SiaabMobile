import { forwardRef, type AnchorHTMLAttributes } from 'react'
import { navigate } from './navigation'

/** Stands in for next/link on the test copy. */
const Link = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }>(({ href, onClick, ...rest }, ref) =>
  <a ref={ref} href={href} {...rest} onClick={(event) => {
    onClick?.(event)
    if (event.defaultPrevented) return
    event.preventDefault()
    navigate(href)
  }} />)
Link.displayName = 'Link'
export default Link
