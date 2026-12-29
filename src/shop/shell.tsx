'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Sheet, TabBar } from 'glisse'
import { Heart, House, LayoutGrid, MapPin, Menu, Moon, PhoneCall, Search, ShoppingCart, Sun, UserRound } from '../components/icons'
import { BrandMark } from '../components/BrandMark'
import { telLink } from '../components/Storefront'
import { useStoreData } from '../context/StoreDataContext'
import { useLanguage, useT } from '../i18n'
import { filledCategories, isDeal } from '../lib/categories'
import { THEME_COOKIE, type Theme } from '../lib/theme'
import { cartCount, cartItems, useProducts, useShop } from './state'

/** What the shop has to browse right now. Anything without a product is left out, everywhere it is listed. */
export function useBrowse() {
  const products = useProducts()
  const { upcomingPhones } = useStoreData()
  return {
    departments: filledCategories(products),
    more: [
      ...(products.some(isDeal) ? [{ key: 'deals', label: 'Deals' }] : []),
      ...(products.length ? [{ key: 'new', label: 'New arrivals' }] : []),
      ...(upcomingPhones.length ? [{ key: 'upcoming', label: 'Pre-orders' }] : []),
    ],
  }
}

function ThemeButton() {
  const t = useT()
  const [theme, setTheme] = useState<Theme | null>(null)
  useEffect(() => { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light') }, [])
  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.setAttribute('data-theme', next)
    try { document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax` } catch { /* cookies blocked: lasts until reload */ }
    setTheme(next)
  }
  return <button type="button" className="s-icon" onClick={toggle} aria-label={theme === 'dark' ? t("Switch to light theme") : t("Switch to dark theme")}>{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}</button>
}

function LanguageButton() {
  const { lang, setLang } = useLanguage()
  return <button type="button" className="s-icon s-lang" onClick={() => setLang(lang === 'am' ? 'en' : 'am')} aria-label={lang === 'am' ? 'EN: switch to English' : 'አማ: ወደ አማርኛ ቀይር (Amharic)'}>{lang === 'am' ? 'EN' : 'አማ'}</button>
}

export function Logo() {
  const t = useT()
  return <Link href="/" className="s-logo" aria-label={t("siaabmobile home")}><BrandMark size={34} /><span>{t("siaab")}<b>{t("mobile")}</b></span></Link>
}

function HeaderSearch() {
  const t = useT()
  const router = useRouter()
  const query = useSearchParams().get('q') ?? ''
  const [text, setText] = useState(query)
  useEffect(() => setText(query), [query])
  const submit = (event: FormEvent) => { event.preventDefault(); if (text.trim()) router.push(`/search?q=${encodeURIComponent(text.trim())}`) }
  return <form className="s-top-search" role="search" onSubmit={submit}><button type="submit" aria-label={t("Search")}><Search size={18} /></button><input type="search" value={text} onChange={(event) => setText(event.target.value)} placeholder={t("Search products")} aria-label={t("Search products")} enterKeyHint="search" /></form>
}

export function TopBar() {
  const t = useT()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const { departments, more } = useBrowse()
  const { cart, saved } = useShop()
  const products = useProducts()
  const { shop } = useStoreData()
  const count = cartCount(cartItems(cart, products))
  const savedCount = products.filter((item) => saved.includes(item.id)).length
  useEffect(() => setOpen(false), [pathname])
  const current = (key: string) => pathname === `/${key}` || pathname.startsWith(`/${key}/`) ? 'page' as const : undefined
  const groups: [string, { key: string; label: string }[]][] = [
    [t("Shop"), [...departments, { key: 'all', label: 'All products' }]],
    [t("Explore"), [...more, { key: 'brands', label: 'Brands' }, { key: 'trade-in', label: 'Trade-in' }]],
    [t("Account and help"), [{ key: 'saved', label: 'Saved items' }, { key: 'account', label: 'Account' }, { key: 'cart', label: 'Cart' }, { key: 'help', label: 'Help' }, { key: 'about', label: 'Our story' }, { key: 'contact', label: 'Contact' }]],
  ]
  return <>
    <header className="s-header">
      <div className="s-wrap s-head">
        <button type="button" className="s-icon s-menu" onClick={() => setOpen(true)} aria-label={t("Open menu")} aria-haspopup="dialog"><Menu size={21} /></button>
        <Logo />
        <HeaderSearch />
        <div className="s-actions">
          <LanguageButton />
          <Link href="/saved" className="s-icon" aria-label={`${t("Saved items")} (${savedCount})`}><Heart size={19} className="s-heart-icon" />{savedCount > 0 && <sup>{savedCount}</sup>}</Link>
          <ThemeButton />
          <Link href="/account" className="s-icon s-wide" aria-label={t("Account")}><UserRound size={20} /></Link>
          <Link href="/cart" className="s-icon s-wide" aria-label={`${t("Cart")} (${count})`}><ShoppingCart size={20} />{count > 0 && <sup>{count}</sup>}</Link>
        </div>
      </div>
      <nav className="s-wrap s-nav" aria-label={t("Main navigation")}>{[...departments, ...more, { key: 'brands', label: 'Brands' }, { key: 'trade-in', label: 'Trade-in' }, { key: 'contact', label: 'Contact' }].map((item) => <Link key={item.key} href={`/${item.key}`} aria-current={current(item.key)}>{t(item.label)}</Link>)}</nav>
    </header>
    <Sheet open={open} onOpenChange={setOpen} title={t("Menu")} closeButton snapPoints={[0.86]} className="s-sheet">
      <div className="s-menu-body">
        {groups.map(([title, links]) => <section key={title}><h2>{title}</h2><div>{links.map((item) => <Link key={item.key} href={`/${item.key}`} aria-current={current(item.key)} onClick={() => setOpen(false)}>{t(item.label)}</Link>)}</div></section>)}
        <a className="s-btn s-btn-quiet" href={telLink(shop.phones[0] ?? '')}><PhoneCall size={17} />{shop.phones[0]}</a>
        <p><MapPin size={15} />{shop.address}</p>
      </div>
    </Sheet>
  </>
}

/** The phone menu bar. Like the design it follows, it folds to Home and Search while scrolling down and returns on the way up. */
export function BottomBar() {
  const t = useT()
  const pathname = usePathname()
  const router = useRouter()
  const { departments } = useBrowse()
  const { cart } = useShop()
  const products = useProducts()
  const count = cartCount(cartItems(cart, products))
  const [folded, setFolded] = useState(false)
  // The joining bounce waits for the first split, so the bar doesn't bounce as the page opens.
  const [moved, setMoved] = useState(false)
  const anchor = useRef(0)
  useEffect(() => { setFolded(false); anchor.current = window.scrollY }, [pathname])
  useEffect(() => {
    const onScroll = () => {
      const y = Math.max(0, window.scrollY)
      const by = y - anchor.current
      if (y < 55 || by < -8) { setFolded(false); anchor.current = y } else if (by > 8) { setFolded(true); setMoved(true); anchor.current = y }
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // Set by hand: React 18 and the version inside Next.js disagree on how to write `inert`.
  const full = useRef<HTMLDivElement>(null)
  const small = useRef<HTMLDivElement>(null)
  useEffect(() => { full.current?.toggleAttribute('inert', folded); small.current?.toggleAttribute('inert', !folded) }, [folded])
  // Only the bubble under the finger bends, and only while it is lifted. The bar's own glass spans the screen,
  // and bending the page behind that made phones stutter.
  useEffect(() => full.current?.querySelector('.lg-tab-bar-glass')?.setAttribute('data-glisse-refraction', 'off'), [])
  const root = pathname.split('/')[1] ?? ''
  const active = root === '' ? 'home' : root === 'categories' || root === 'all' || departments.some((item) => item.key === root) ? 'categories' : ['search', 'cart', 'account'].includes(root) ? root : null
  const items = [
    { value: 'home', label: t("Home"), icon: <House />, href: '/' },
    { value: 'categories', label: t("Categories"), icon: <LayoutGrid />, href: '/categories' },
    { value: 'search', label: t("Search"), icon: <Search />, href: '/search' },
    { value: 'cart', label: count ? <>{t("Cart")}<sup>{count}</sup></> : t("Cart"), icon: <ShoppingCart />, href: '/cart' },
    { value: 'account', label: t("Account"), icon: <UserRound />, href: '/account' },
  ]
  return <nav className={`s-bottom ${folded ? 'is-folded' : ''}`} data-moved={moved || undefined} aria-label={t("Mobile navigation")}>
    <div className="s-pills" aria-hidden="true"><i className="s-pill-shade" /><i className="s-pill-shade" /><i /><i /></div>
    <div className="s-bottom-full" ref={full}><TabBar items={items} value={active} link={Link} aria-label={t("Mobile navigation")} data-glisse-refraction="on" /></div>
    <div className="s-bottom-small" ref={small}><button type="button" aria-label={t("Home")} onClick={() => router.push('/')}><House /></button><button type="button" aria-label={t("Search")} onClick={() => router.push('/search')}><Search /></button></div>
  </nav>
}

export function ShopFooter() {
  const t = useT()
  const { shop } = useStoreData()
  const { departments, more } = useBrowse()
  const groups: [string, { key: string; label: string }[]][] = [
    [t("Shop"), [...departments, ...more, { key: 'brands', label: 'Brands' }]],
    [t("Customer care"), [{ key: 'trade-in', label: 'Trade-in' }, { key: 'help', label: 'Help' }, { key: 'account', label: 'Account' }, { key: 'saved', label: 'Saved items' }]],
    [shop.name, [{ key: 'about', label: 'Our story' }, { key: 'contact', label: 'Contact' }]],
  ]
  const links = (items: { key: string; label: string }[]) => items.map((item) => <Link key={item.key} href={`/${item.key}`}>{t(item.label)}</Link>)
  return <footer className="s-footer"><div className="s-wrap">
    <div className="s-footer-top"><Logo /><div><a href={telLink(shop.phones[0] ?? '')}><PhoneCall size={17} />{shop.phones[0]}</a><a href={shop.mapUrl} target="_blank" rel="noreferrer"><MapPin size={17} />{t("Get directions")}</a></div></div>
    <div className="s-footer-grid">{groups.map(([title, items]) => <div key={title}><h3>{title}</h3>{links(items)}</div>)}</div>
    <div className="s-footer-fold">{groups.map(([title, items]) => <details key={title}><summary>{title}</summary>{links(items)}</details>)}</div>
    <p className="s-footer-shop">{shop.address}<br />{shop.hours}{shop.second && <><br />{t("Our second shop")}: <a href={shop.second.mapUrl} target="_blank" rel="noreferrer">{shop.second.address}</a></>}</p>
    <p className="s-footer-note">© {new Date().getFullYear()} {shop.name}{t(". All rights reserved.")} {t("Prices and availability may change. Confirm with our team before visiting.")}</p>
    {/* The developer's credit; the developer is not the shop owner. */}
    <p className="s-footer-note">Website by <a href="https://t.me/ELR0E" target="_blank" rel="noreferrer">Elroe Fikremariam</a> · <a href="tel:+251994261461">+251994261461</a> · <a href="https://t.me/ELR0E" target="_blank" rel="noreferrer">Telegram</a> · <a href="https://www.instagram.com/elroe_e" target="_blank" rel="noreferrer">Instagram</a></p>
  </div></footer>
}
