import { useSyncExternalStore } from 'react'
import { defaultStoreData, type StoreData } from '../context/StoreDataContext'
import { placeholderImages } from '../data/phones'
import { categories, needsMemory, shopImage } from '../lib/categories'
import { colorHex, splitColors } from '../lib/colors'
import { buildCatalog, type PublicModel, type PublicModelPhoto, type PublicUsedUnit, type PublicVariant } from '../lib/db/catalog-rows'
import { modelSlug } from '../lib/format'
import type { Category, Phone } from '../types'
import { exampleUpcoming, seedProducts } from './products'

/*
 * The test copy's stand-in for the shop database and the admin's server routes. It lives in the page's memory:
 * nothing is sent anywhere, and a reload puts the sample products back. What the shop shows is worked out by the
 * same code the real shop uses (buildCatalog), so a category appears and disappears here for the same reasons.
 */
type Model = PublicModel & { expected_price_range: string | null; spec_meta: Record<string, unknown> }
type Variant = PublicVariant & { cost_price: number | null; low_stock_threshold: number; is_published: boolean }
type Unit = PublicUsedUnit & { is_published: boolean; status: string; reserved_until: null; sold_at: null; cost_price: number | null; imei: string | null; notes_internal: string }
type Photo = { id: string; owner: string; url: string; alt_text: string }
type Rows = { models: Model[]; variants: Variant[]; units: Unit[]; photos: Photo[] }

let rows: Rows = {
  models: seedProducts.map((item) => ({ id: item.id, created_at: item.createdAt, brand: item.brand, name: item.model, slug: item.slug, category: item.category, status: 'available', expected_date: null, expected_price_range: null, tagline: item.about, specs: item.specs, spec_meta: {}, specs_reviewed: true })),
  variants: seedProducts.flatMap((item) => item.sizes.map((size, index) => ({ id: `${item.id}-${index}`, model_id: item.id, ram_gb: size.ramGb, storage_gb: size.storageGb, color_name: item.color, color_hex: item.colorHex, price: size.price, old_price: size.oldPrice ?? null, stock_count: size.stock, stock_status: 'in_stock', cost_price: null, low_stock_threshold: 2, is_published: true }))),
  units: [], photos: [],
}
const listeners = new Set<() => void>()
const change = (next: Partial<Rows>) => { rows = { ...rows, ...next }; listeners.forEach((listener) => listener()) }
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const useRows = () => useSyncExternalStore(subscribe, () => rows)

const seeds = new Map(seedProducts.map((item) => [item.id, item]))
let withExamples = true
export function showExamples(on: boolean) { withExamples = on; change({}) }
const listed = (modelId: string) => withExamples || !seeds.get(modelId)?.example
const photosOf = (owner: string) => rows.photos.filter((photo) => photo.owner === owner)

/** What customers see: published stock of confirmed products, as the database views on the real site allow. */
export function shopProducts(): Phone[] {
  const models = rows.models.filter((model) => model.status === 'available' && model.specs_reviewed && listed(model.id))
  const photos = rows.photos.map((photo, sort_order): PublicModelPhoto => ({ model_id: photo.owner, path: photo.url, alt_text: photo.alt_text, sort_order, is_main: false }))
  const units = rows.units.filter((unit) => unit.is_published).map((unit) => ({ ...unit, photos: photosOf(unit.id).map((photo, sort_order) => ({ path: photo.url, alt_text: photo.alt_text, sort_order })) }))
  const catalog = buildCatalog({ models, variants: rows.variants.filter((variant) => variant.is_published), photos, units }, (path) => path)
  return catalog.map((product) => {
    const model = models.find((item) => item.slug === product.slug)
    const seed = model && seeds.get(model.id)
    if (!model || !seed) return product
    const plain = !product.ram && !product.storageOptions.some((option) => option.gb)
    return { ...product, popular: seed.popular, ...(seed.example ? { example: true } : {}), ...(seed.configuration && plain ? { configuration: seed.configuration } : {}), ...(seed.image && !photosOf(model.id).length ? { images: [seed.image] } : {}) }
  })
}

/** The live site lists no upcoming phones today. */
export function shopData(): StoreData {
  const added = rows.models.filter((model) => model.status === 'upcoming' && model.specs_reviewed).map((model) => ({
    id: model.id, slug: model.slug, brand: model.brand, model: model.name, expectedDate: model.expected_date ?? 'To be announced', dateSort: '9999-12-31', teaser: 'More details coming soon.',
    expectedPriceRange: model.expected_price_range || 'To be announced', keyRumoredSpecs: ['Details to be announced'], image: photosOf(model.id)[0]?.url ?? (model.category === 'phones' ? placeholderImages(model.slug)[0]! : shopImage(model.category)), notifyEnabled: true,
  }))
  return { ...defaultStoreData, upcomingPhones: [...added, ...(withExamples ? exampleUpcoming : [])] }
}

type Body = Record<string, unknown>
const refuse = (error: string) => ({ status: 400, body: { error } })
const done = (body: Body = { ok: true }) => ({ status: 200, body })
let count = 0
const newId = () => `new-${count += 1}`
const text = (value: unknown) => typeof value === 'string' ? value : ''

function list() {
  const related = (row: { model_id: string }) => {
    const model = rows.models.find((item) => item.id === row.model_id)!
    return { ...row, phone_models: { name: model.name, slug: model.slug, category: model.category, specs_reviewed: model.specs_reviewed, brands: { name: model.brand } } }
  }
  return done({
    models: rows.models.filter((model) => listed(model.id)).map((model) => ({ ...model, brands: { name: model.brand } })),
    variants: rows.variants.filter((row) => listed(row.model_id)).map(related), used: rows.units.filter((row) => listed(row.model_id)).map(related),
  })
}

function add(body: Body) {
  const category = body.category as Category
  const size = (body.variant ?? body.unit) as Body | undefined
  if (size && needsMemory(category) && !(Number(size.ramGb) && Number(size.storageGb))) return refuse('Enter the RAM and storage. Only wearables, games and accessories can go without.')
  const saved = rows.models.find((model) => model.slug === body.slug)
  if (saved && body.kind !== 'new') return refuse('That product is already saved.')
  if (saved && saved.category !== category) {
    const label = categories.find((item) => item.key === saved.category)!.label
    if (rows.variants.some((row) => row.model_id === saved.id) || rows.units.some((row) => row.model_id === saved.id)) return refuse(`This product is already saved under ${label}. Choose ${label} here, or change its category with Edit.`)
  }
  const id = saved?.id ?? newId()
  const model: Model = saved ? { ...saved, category } : {
    id, created_at: new Date().toISOString(), brand: text(body.brand), name: text(body.model), slug: text(body.slug), category, status: body.kind === 'upcoming' ? 'upcoming' : 'available',
    expected_date: text(body.expectedDate) || null, expected_price_range: text(body.expectedPriceRange) || null, tagline: '', specs: body.specs as Body, spec_meta: {}, specs_reviewed: body.specsReviewed === true,
  }
  const models = saved ? rows.models.map((item) => item.id === id ? model : item) : [model, ...rows.models]
  if (body.kind === 'new' && size) {
    const names = splitColors(text(size.colorName))
    const same = (name: string) => rows.variants.some((row) => row.model_id === id && row.ram_gb === size.ramGb && row.storage_gb === size.storageGb && row.color_name.toLowerCase() === name.toLowerCase())
    if (names.some(same)) return refuse('That colour, RAM and storage combination already exists for this phone.')
    const variants = names.map((name): Variant => ({ id: newId(), model_id: id, ram_gb: Number(size.ramGb), storage_gb: Number(size.storageGb), color_name: name, color_hex: colorHex(name), price: Number(size.price), old_price: null, stock_count: Number(size.stockCount), stock_status: 'in_stock', cost_price: size.costPrice === undefined ? null : Number(size.costPrice), low_stock_threshold: 2, is_published: body.isPublished === true }))
    change({ models, variants: [...variants, ...rows.variants] })
    return done({ modelId: id })
  }
  if (body.kind === 'used' && size) {
    const unit: Unit = { id: newId(), model_id: id, ram_gb: Number(size.ramGb), storage_gb: Number(size.storageGb), color_name: text(size.colorName), grade: size.grade as Unit['grade'], battery_health_pct: size.batteryHealthPct === undefined ? null : Number(size.batteryHealthPct), accessories: text(size.accessories), warranty_months: Number(size.warrantyMonths), price: Number(size.price), display_status: 'available', photos: [], is_published: body.isPublished === true, status: 'available', reserved_until: null, sold_at: null, cost_price: null, imei: null, notes_internal: text(size.notesInternal) }
    change({ models, units: [unit, ...rows.units] })
    return done({ modelId: id, unitId: unit.id })
  }
  change({ models })
  return done({ modelId: id })
}

const columns: Record<string, string> = { ramGb: 'ram_gb', storageGb: 'storage_gb', colorName: 'color_name', stockCount: 'stock_count', price: 'price', lowStockThreshold: 'low_stock_threshold', isPublished: 'is_published', costPrice: 'cost_price', grade: 'grade', batteryHealthPct: 'battery_health_pct', accessories: 'accessories', warrantyMonths: 'warranty_months', imei: 'imei', notesInternal: 'notes_internal', category: 'category', name: 'name', specs: 'specs', specMeta: 'spec_meta', specsReviewed: 'specs_reviewed', expectedDate: 'expected_date', expectedPriceRange: 'expected_price_range' }

function edit({ type, id, ...body }: Body) {
  const values = Object.fromEntries(Object.entries(body).flatMap(([key, value]) => columns[key] ? [[columns[key], value]] : []))
  const apply = <T extends { id: string }>(items: T[]) => items.map((item) => item.id === id ? { ...item, ...values } : item)
  if (type === 'model') change({ models: apply(rows.models).map((model) => model.id === id && body.name ? { ...model, slug: modelSlug(model.brand, model.name) } : model) })
  else if (type === 'variant') change({ variants: apply(rows.variants).map((row) => row.id === id ? { ...row, color_hex: colorHex(row.color_name) } : row) })
  else change({ units: apply(rows.units) })
  return done()
}

function remove({ type, id }: Body) {
  if (type === 'model') change({ models: rows.models.filter((row) => row.id !== id) })
  else if (type === 'variant') change({ variants: rows.variants.filter((row) => row.id !== id) })
  else change({ units: rows.units.filter((row) => row.id !== id) })
  return done()
}

function photos(method: string, query: URLSearchParams, body: Body) {
  if (method === 'POST') change({ photos: [...rows.photos, { id: newId(), owner: text(body.entityId), url: text(body.dataUrl), alt_text: text(body.altText) }] })
  if (method === 'DELETE') change({ photos: rows.photos.filter((photo) => photo.id !== body.id) })
  if (method === 'PATCH') { const order = body.photoIds as string[]; change({ photos: [...rows.photos].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) }) }
  return done({ photos: photosOf(query.get('modelId') ?? query.get('unitId') ?? '').map(({ owner: _owner, ...photo }, sort_order) => ({ ...photo, path: '', sort_order, is_main: sort_order === 0 })) })
}

/** Answers the admin's requests on the spot. Returns undefined for anything the test copy does not cover. */
export function answer(url: string, method: string, body: Body): { status: number; body: Body } | undefined {
  const [path, query] = url.split('?')
  if (path === '/api/admin/inventory') return method === 'GET' ? list() : method === 'POST' ? add(body) : method === 'PATCH' ? edit(body) : remove(body)
  if (path === '/api/admin/photos') return photos(method, new URLSearchParams(query), body)
  if (path === '/api/admin/specs') return done({ specs: {}, metadata: {}, providers: [] })
  return undefined
}
