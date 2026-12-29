import { Suspense } from 'react'
import { cookies } from 'next/headers'
import { LANGUAGE_COOKIE, parseLanguage } from '../../src/i18n/language'
import { categories, isCategory, productPath } from '../../src/lib/categories'
import { fullPhoneName } from '../../src/lib/format'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import App from '../../src/App'
import { getPublicCatalog } from '../../src/lib/db/public-catalog'
import { loadStorefront } from '../../src/lib/db/public-store'
import type { Phone } from '../../src/types'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }): Promise<Metadata> {
  const { slug = [] } = await params
  const alternates = { canonical: `/${slug.join('/')}` }
  if (isCategory(slug[0]) && slug[1]) {
    let catalog: Phone[] = []
    try { catalog = await getPublicCatalog() } catch (error) { console.error('Could not load dynamic metadata from the shop database.', error) }
    const phone = catalog.find((item) => productPath(item) === `/${slug.join('/')}`)
    // A phone without a photo carries inline SVG art, which chat apps cannot draw, so it shares the shop picture.
    if (phone) return {
      title: `${fullPhoneName(phone.brand, phone.model)}`,
      alternates,
      description: `${fullPhoneName(phone.brand, phone.model)}: stock, ETB price, storage options, warranty and full specifications at Siaab Mobile.`,
      openGraph: { title: `${fullPhoneName(phone.brand, phone.model)} | Siaab Mobile`, description: `${fullPhoneName(phone.brand, phone.model)} at Siaab Mobile.`, images: [phone.images.find((image) => !image.startsWith('data:')) ?? '/og-image.png'] },
    }
  }
  const titles: Record<string, string> = {
    '': 'Find your next phone',
    ...Object.fromEntries(categories.map((item) => [item.key, item.title])),
    categories: 'Categories',
    all: 'All products',
    deals: 'Deals',
    new: 'New arrivals',
    search: 'Search',
    cart: 'Your cart',
    saved: 'Saved items',
    account: 'Account',
    help: 'Help',
    compare: 'Compare products',
    upcoming: 'Upcoming phones',
    'trade-in': 'Trade in your phone',
    about: 'Our story',
    contact: 'Visit or contact us',
    brands: 'Shop by brand',
  }
  return { title: titles[slug.join('/')] ?? 'Page not found', alternates }
}

function LoadingStorefront() {
  return <main className="container page-container" aria-busy="true"><p>Loading Siaab Mobile…</p></main>
}

const knownPages = new Set(['', ...categories.map((item) => item.key), 'categories', 'all', 'deals', 'new', 'search', 'cart', 'saved', 'account', 'help', 'compare', 'upcoming', 'trade-in', 'about', 'contact', 'brands'])

export default async function StorefrontPage({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  const initialLang = parseLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value)
  const { catalog, storeData, offline } = await loadStorefront()
  const path = slug.join('/')
  const isPhonePage = catalog.some((item) => productPath(item) === `/${path}`)
  // Staff can move a product to another category, which moves its page; links shared before that still arrive.
  const moved = !isPhonePage && slug.length === 2 && isCategory(slug[0]) ? catalog.find((item) => item.slug === slug[1]) : undefined
  if (moved) redirect(productPath(moved))
  if (!knownPages.has(path) && !isPhonePage) notFound()
  return <Suspense fallback={<LoadingStorefront />}><App initialPhones={catalog} initialLang={initialLang} initialStoreData={storeData} offline={offline} /></Suspense>
}
