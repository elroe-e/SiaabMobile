'use client'

import { useEffect, useMemo, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { SearchField, Sheet } from 'glisse'
import { SlidersHorizontal } from '../components/icons'
import { useT } from '../i18n'
import { categories, categoryOf, filledCategories, isCategory, isDeal } from '../lib/categories'
import { defaultFilters, filterPhones, type CatalogFilters } from '../lib/filters'
import type { Phone } from '../types'
import { byNewest } from './home'
import { BrandGrid, PageHead, ProductGrid, Section, useMoney } from './parts'
import { useProducts } from './state'

type Filters = CatalogFilters & { category: string }
const params: [keyof Filters, string][] = [['search', 'q'], ['category', 'category'], ['brand', 'brand'], ['storage', 'storage'], ['condition', 'condition'], ['availability', 'availability'], ['minPrice', 'min'], ['maxPrice', 'max'], ['sort', 'sort'], ['fiveG', '5g']]
const priceCeiling = (items: Phone[]) => Math.max(defaultFilters.maxPrice, Math.ceil(Math.max(0, ...items.map((item) => item.price)) / 10000) * 10000)

const readFilters = (query: URLSearchParams, ceiling: number, sort: string): Filters => ({
  search: query.get('q') ?? '',
  category: query.get('category') ?? '',
  brand: query.get('brand') ?? '',
  storage: query.get('storage') ?? '',
  condition: query.get('condition') ?? '',
  availability: query.get('availability') ?? '',
  fiveG: query.get('5g') === 'true',
  minPrice: Number(query.get('min')) || 0,
  maxPrice: Number(query.get('max')) || ceiling,
  sort: query.get('sort') ?? sort,
})

function SearchForm({ value }: { value: string }) {
  const t = useT()
  const router = useRouter()
  const [text, setText] = useState(value)
  useEffect(() => setText(value), [value])
  const submit = (event: FormEvent) => { event.preventDefault(); router.push(text.trim() ? `/search?q=${encodeURIComponent(text.trim())}` : '/search') }
  return <form className="s-search" role="search" onSubmit={submit}><SearchField size="lg" value={text} onValueChange={setText} placeholder={t("Search a brand or model")} aria-label={t("Search products")} enterKeyHint="search" /><button type="submit" className="s-btn">{t("Search")}</button></form>
}

/** Every product list: a category, all products, deals, new arrivals and search results. */
export function CatalogPage() {
  const t = useT()
  const money = useMoney()
  const router = useRouter()
  const pathname = usePathname()
  const query = useSearchParams()
  const all = useProducts()
  const [open, setOpen] = useState(false)
  const route = pathname.slice(1)
  const pool = useMemo(() => isCategory(route) ? all.filter((item) => categoryOf(item) === route) : route === 'deals' ? all.filter(isDeal) : route === 'new' ? byNewest(all) : all, [all, route])
  const ceiling = useMemo(() => priceCeiling(pool), [pool])
  const sort = route === 'new' ? 'newest' : defaultFilters.sort
  const filters = readFilters(query, ceiling, sort)
  const defaults: Filters = { ...defaultFilters, category: '', maxPrice: ceiling, sort }
  const results = filterPhones(pool, filters).filter((item) => !filters.category || categoryOf(item) === filters.category)
  const category = categories.find((item) => item.key === route)
  const title = category ? t(category.title) : route === 'deals' ? t("Deals") : route === 'new' ? t("New arrivals") : route === 'search' ? t("Search") : filters.brand || t("All products")
  const text = category ? t(category.text) : route === 'search' && filters.search ? `${t("Results for")} “${filters.search}”` : undefined

  if (route === 'search' && !filters.search) return <div className="s-wrap s-page"><PageHead title={title} /><SearchForm value="" />{all.length > 0 && <Section title={t("Shop by brand")}><BrandGrid products={all} /></Section>}</div>

  const go = (next: Filters) => {
    const search = new URLSearchParams()
    for (const [key, name] of params) if (next[key] !== defaults[key] && next[key] !== '' && next[key] !== false) search.set(name, String(next[key]))
    router.replace(search.size ? `${pathname}?${search}` : pathname, { scroll: false })
  }
  const update = (change: Partial<Filters>) => go({ ...filters, ...change })
  const clear = () => go({ ...defaults, search: filters.search })
  const active = params.filter(([key]) => key !== 'search' && key !== 'sort' && filters[key] !== defaults[key]).length
  const brands = [...new Set(pool.map((item) => item.brand))].sort((a, b) => a.localeCompare(b))
  const departments = filledCategories(pool)
  const hasPhones = departments.some((item) => item.key === 'phones')
  const choose = (label: string, key: 'category' | 'brand' | 'storage' | 'condition' | 'availability' | 'sort', options: [string, string][]) =>
    <label>{label}<select value={filters[key]} onChange={(event) => update({ [key]: event.target.value })}>{options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
  return <div className="s-wrap s-page">
    <PageHead title={title} {...(text ? { text } : {})} />
    {route === 'search' && <SearchForm value={filters.search} />}
    <div className="s-tools"><p role="status">{results.length} {t(results.length === 1 ? 'item' : 'items')}</p><button type="button" className="s-btn s-btn-quiet" onClick={() => setOpen(true)} aria-haspopup="dialog"><SlidersHorizontal size={16} />{t("Filters & sort")}{active > 0 && <b>{active}</b>}</button></div>
    {results.length ? <ProductGrid products={results} /> : <div className="s-panel s-empty"><h2>{t("No matching products")}</h2><p>{t("Try another search or clear the filters to see more.")}</p>{active > 0 ? <button type="button" className="s-btn" onClick={clear}>{t("Clear filters")}</button> : <Link href="/all" className="s-btn">{t("All products")}</Link>}</div>}
    <Sheet open={open} onOpenChange={setOpen} title={t("Filters & sort")} closeButton className="s-sheet">
      <div className="s-filters">
        {departments.length > 1 && choose(t("Category"), 'category', [['', t("All")], ...departments.map((item): [string, string] => [item.key, t(item.label)])])}
        {choose(t("Brand"), 'brand', [['', t("All brands")], ...brands.map((item): [string, string] => [item, item])])}
        {hasPhones && choose(t("Storage"), 'storage', [['', t("Any storage")], ['128', t("128 GB or more")], ['256', t("256 GB or more")], ['512', t("512 GB or more")]])}
        {choose(t("Condition"), 'condition', [['', t("Any condition")], ['new', t("New")], ['refurbished', t("Refurbished")]])}
        {choose(t("Availability"), 'availability', [['', t("All")], ['in_stock', t("In stock")], ['low_stock', t("Few left")], ['out_of_stock', t("Sold out")]])}
        {choose(t("Sort by"), 'sort', [['popular', t("Most popular")], ['price-asc', t("Price: low to high")], ['price-desc', t("Price: high to low")], ['newest', t("Newest added")]])}
        <label className="s-filters-wide">{t("Maximum price")}: {money(filters.maxPrice)}<input type="range" min={0} max={ceiling} step={5000} value={filters.maxPrice} onChange={(event) => update({ maxPrice: Number(event.target.value) || 5000 })} /></label>
        {hasPhones && <label className="s-filters-check"><input type="checkbox" checked={filters.fiveG} onChange={(event) => update({ fiveG: event.target.checked })} /> {t("5G capable")}</label>}
        <div className="s-filters-wide s-row"><button type="button" className="s-btn s-btn-quiet" onClick={clear}>{t("Clear filters")}</button><button type="button" className="s-btn" onClick={() => setOpen(false)}>{t("Show")} {results.length} {t(results.length === 1 ? 'item' : 'items')}</button></div>
      </div>
    </Sheet>
  </div>
}
