'use client'

import Link from 'next/link'
import { ArrowRight, CalendarClock, LayoutGrid } from 'lucide-react'
import { HeroCarousel, newestPhones } from '../components/HeroCarousel'
import { useStoreData } from '../context/StoreDataContext'
import { useT } from '../i18n'
import { categoryOf, isDeal, shopImage } from '../lib/categories'
import { fullPhoneName, openingHoursForSearch } from '../lib/format'
import { BrandGrid, DealIcon, ProductRail, Section, StarIcon } from './parts'
import { useBrowse } from './shell'
import { useProducts } from './state'

export const priceBands: { label: string; min: number; max: number }[] = [
  { label: 'Under 20,000 birr', min: 0, max: 19999 },
  { label: '20,000 to 39,999 birr', min: 20000, max: 39999 },
  { label: '40,000 to 79,999 birr', min: 40000, max: 79999 },
  { label: '80,000 birr and up', min: 80000, max: Infinity },
]

export function CategoryGrid() {
  const t = useT()
  const { departments } = useBrowse()
  return <nav className="s-grid-icons" aria-label={t("Shop by category")}>
    {departments.map((item) => <Link key={item.key} href={`/${item.key}`}><span><img src={shopImage(item.key)} alt="" width="80" height="70" /></span>{t(item.label)}</Link>)}
    <Link href="/all"><span><LayoutGrid strokeWidth={1.5} /></span>{t("All products")}</Link>
  </nav>
}

export function ExploreStrip() {
  const t = useT()
  const { more } = useBrowse()
  if (!more.length) return null
  const icons: Record<string, React.ReactNode> = { deals: <DealIcon />, new: <StarIcon />, upcoming: <CalendarClock /> }
  return <nav className="s-strip" aria-label={t("Explore")}>{more.map((item) => <Link key={item.key} href={`/${item.key}`}>{icons[item.key]}{t(item.label)}</Link>)}</nav>
}

export const byNewest = <T extends { createdAt: string }>(items: T[]) => {
  const time = (item: T) => Date.parse(item.createdAt) || 0
  return [...items].sort((a, b) => time(b) - time(a))
}

export function HomePage() {
  const t = useT()
  const products = useProducts()
  const { shop, upcomingPhones } = useStoreData()
  const { departments } = useBrowse()
  const deals = products.filter(isDeal)
  const phones = products.filter((item) => categoryOf(item) === 'phones')
  const bands = priceBands.filter((band) => phones.some((item) => item.price >= band.min && item.price <= band.max))
  const schema = { '@context': 'https://schema.org', '@type': ['LocalBusiness', 'Store'], name: shop.name, description: shop.tagline, telephone: shop.phones[0], email: shop.email, address: { '@type': 'PostalAddress', streetAddress: shop.address, addressLocality: 'Addis Ababa', addressCountry: 'ET' }, openingHours: openingHoursForSearch(shop.hours), url: shop.siteUrl }
  return <div className="s-home home-page">
    <script type="application/ld+json">{JSON.stringify(schema)}</script>
    <section className="s-hero s-wrap">
      <div className="s-hero-copy"><h1>{t("Find your next phone")}</h1><p>{t("Find the right device, get honest advice, and make every upgrade a little easier. Right here in Addis.")}</p><div><Link href="/phones" className="s-btn">{t("Shop phones")} <ArrowRight size={17} /></Link><Link href="/trade-in" className="s-btn s-btn-quiet">{t("Get trade-in value")}</Link></div></div>
      <HeroCarousel phones={newestPhones(phones)} />
    </section>
    <div className="s-wrap"><CategoryGrid /><ExploreStrip /></div>
    {deals.length > 0 && <Section title={t("Spotlight deals")} link={t("See all")} to="/deals" tinted><ProductRail products={deals.slice(0, 8)} /></Section>}
    {products.length > 0 && <Section title={t("New arrivals")} link={t("See all")} to="/new"><ProductRail products={byNewest(products).slice(0, 8)} /></Section>}
    {upcomingPhones.length > 0 && <Section title={t("Pre-orders")} link={t("See all")} to="/upcoming"><div className="s-rail">{upcomingPhones.slice(0, 6).map((item) => <article className="s-card" key={item.id}><Link href="/upcoming" className="s-card-media"><img src={item.image} alt="" loading="lazy" /></Link><span className="s-badge s-badge-plain">{t("Pre-order")}</span><div className="s-card-copy"><small>{item.expectedDate}</small><h3><Link href="/upcoming">{fullPhoneName(item.brand, item.model)}</Link></h3><p className="s-price"><span>{item.expectedPriceRange}</span></p><Link href="/upcoming" className="s-btn">{t("Details")}</Link></div></article>)}</div></Section>}
    {/* One row per category; phones already lead the page, so they need enough stock to fill a row of their own. */}
    {departments.filter((item) => item.key !== 'phones' || phones.length > 4).map((item) => <Section key={item.key} title={t(item.title)} link={t("See all")} to={`/${item.key}`}><ProductRail products={products.filter((product) => categoryOf(product) === item.key).sort((a, b) => b.popular - a.popular).slice(0, 8)} /></Section>)}
    {products.length > 0 && <Section title={t("Shop by brand")} link={t("See all")} to="/brands"><BrandGrid products={products} limit={8} /></Section>}
    {bands.length > 0 && <Section title={t("Shop phones by price")}><div className="s-prices">{bands.map((band) => <Link key={band.label} href={`/phones?${new URLSearchParams({ ...(band.min ? { min: String(band.min) } : {}), ...(band.max < Infinity ? { max: String(band.max) } : {}) })}`}>{t(band.label)}</Link>)}</div></Section>}
    <section className="s-wrap s-section"><div className="s-banner"><div><h2>{t("Make your old phone part of your new one")}</h2><p>{t("Tell us a little about your device and get an instant estimate. Final value is confirmed in store.")}</p></div><Link href="/trade-in" className="s-btn">{t("Get my estimate")}</Link></div></section>
  </div>
}

export function CategoriesPage() {
  const t = useT()
  return <div className="s-wrap s-page"><div className="s-page-head"><h1>{t("Categories")}</h1></div><CategoryGrid /><ExploreStrip /></div>
}
