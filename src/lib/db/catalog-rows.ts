import { advancedSpecGroups, simpleSpecLines } from '../specs/simple-specs'
import { shopImage } from '../categories'
import { formatStorage } from '../format'
import { phones as samplePhones, placeholderImages } from '../../data/phones'
import type { Category, Phone } from '../../types'

/* Turns the shop's database rows into the products customers see. Kept free of server code, so the test copy uses the same rules. */

export type PublicModel = {
  id: string
  created_at?: string
  brand: string
  name: string
  slug: string
  category: Category
  status: 'available' | 'upcoming'
  expected_date: string | null
  tagline: string
  specs: Record<string, unknown>
  specs_reviewed: boolean
}
export type PublicVariant = {
  id: string
  model_id: string
  ram_gb: number
  storage_gb: number
  color_name: string
  color_hex: string
  price: number
  old_price: number | null
  stock_count: number
  stock_status: 'in_stock' | 'low_stock' | 'out_of_stock'
}
export type PublicUsedUnit = {
  id: string
  model_id: string
  ram_gb: number
  storage_gb: number
  color_name: string
  grade: 'A' | 'B' | 'C'
  battery_health_pct: number | null
  accessories: string
  warranty_months: number
  price: number
  display_status: 'available' | 'reserved' | 'sold'
  photos: { path: string; alt_text: string; sort_order: number }[]
}
export type PublicModelPhoto = { model_id: string; path: string; alt_text: string; sort_order: number; is_main: boolean }


/** What a product without photos shows: a drawn phone, or the picture of its category. */
const standInImages = (model: PublicModel) => model.category === 'phones' ? samplePhones.find((phone) => phone.slug === model.slug)?.images ?? placeholderImages(model.slug) : [shopImage(model.category)]

/** Simple specs for a card; unknown values read "Not specified" and are left off the card. */
function shopSimpleSpecs(specs: Record<string, unknown>, storageGb: number, ramGb: number): Phone['simpleSpecs'] {
  const lines = simpleSpecLines(specs)
  const or = (text: string) => text || 'Not specified'
  return { display: or(lines.display), camera: or(lines.camera), battery: or(lines.battery), storage: storageGb ? formatStorage(storageGb) : '', ram: ramGb ? `${ramGb} GB` : '', chipset: or(lines.chipset) }
}

function toPhone(model: PublicModel, variant: PublicVariant, photos: PublicModelPhoto[], modelVariants: Map<string, PublicVariant[]>, photoUrl: (path: string) => string): Phone {
  const modelPhotos = photos.filter((photo) => photo.model_id === model.id).sort((a, b) => a.sort_order - b.sort_order)
  const storageVariants = modelVariants.get(model.id) ?? [variant]
  const totalStock = storageVariants.reduce((sum, item) => sum + item.stock_count, 0)
  const advancedSpecs = advancedSpecGroups(model.specs)
  const imagePaths = modelPhotos.length ? modelPhotos.map((photo) => photoUrl(photo.path)) : []
  const imageSet = imagePaths.length ? imagePaths : standInImages(model)
  return {
    id: variant.id,
    category: model.category,
    slug: model.slug,
    brand: model.brand,
    model: model.name,
    tagline: model.tagline,
    price: Number(variant.price),
    ...(variant.old_price ? { oldPrice: Number(variant.old_price) } : {}),
    currency: 'ETB',
    stock: totalStock === 0 ? 'out_of_stock' : totalStock <= 2 ? 'low_stock' : 'in_stock',
    stockCount: totalStock,
    condition: 'new',
    // The shop promises 12 months on new phones; it has not said what other products get, so nothing is claimed for them.
    warrantyMonths: model.category === 'phones' ? 12 : 0,
    colors: [...new Map(storageVariants.map((item) => [item.color_name, { name: item.color_name, hex: item.color_hex }])).values()],
    storageOptions: [...new Map(storageVariants.map((item) => [item.storage_gb, { gb: item.storage_gb, price: Number(item.price) }])).values()].sort((a, b) => a.gb - b.gb),
    images: imageSet,
    badges: [],
    popular: variant.stock_count,
    createdAt: model.created_at ?? '',
    tradeInEligible: model.category === 'phones',
    fiveG: model.specs.fiveG === true,
    ram: variant.ram_gb,
    simpleSpecs: shopSimpleSpecs(model.specs, variant.storage_gb, variant.ram_gb),
    advancedSpecs,
  }
}

export type CatalogRows = { models: PublicModel[]; variants: PublicVariant[]; photos: PublicModelPhoto[]; units: PublicUsedUnit[] }

export function buildCatalog({ models, variants, photos, units }: CatalogRows, photoUrl: (path: string) => string): Phone[] {
  const modelVariants = new Map<string, PublicVariant[]>()
  for (const variant of variants) {
    const current = modelVariants.get(variant.model_id) ?? []
    current.push(variant)
    modelVariants.set(variant.model_id, current)
  }
  // One card per phone model, led by its cheapest variant; colours and storage options are gathered inside toPhone.
  const newPhones = models.flatMap((model) => {
    const cheapest = [...(modelVariants.get(model.id) ?? [])].sort((a, b) => Number(a.price) - Number(b.price))[0]
    return cheapest ? [toPhone(model, cheapest, photos, modelVariants, photoUrl)] : []
  })
  const usedPhones = units.map((unit): Phone | null => {
    const model = models.find((item) => item.id === unit.model_id)
    if (!model) return null
    const imagePaths = unit.photos.map((photo) => photoUrl(photo.path))
    const images = imagePaths.length ? imagePaths : standInImages(model)
    return {
      id: unit.id, category: model.category, slug: `${model.slug}-used-${unit.id}`, brand: model.brand, model: model.name,
      tagline: [`Grade ${unit.grade}`, unit.battery_health_pct ? `${unit.battery_health_pct}% battery health` : ''].filter(Boolean).join(' · '),
      price: Number(unit.price), currency: 'ETB', stock: unit.display_status === 'available' ? 'in_stock' : 'out_of_stock',
      stockCount: unit.display_status === 'available' ? 1 : 0, condition: 'refurbished',
      warrantyMonths: unit.warranty_months, colors: [{ name: unit.color_name, hex: '#777777' }],
      storageOptions: [{ gb: unit.storage_gb, price: Number(unit.price) }], images,
      badges: [`Used · Grade ${unit.grade}`, ...(unit.display_status === 'sold' ? ['Sold'] : unit.display_status === 'reserved' ? ['Reserved'] : [])],
      popular: 1, createdAt: model.id, tradeInEligible: false, fiveG: model.specs.fiveG === true,
      ram: unit.ram_gb,
      simpleSpecs: shopSimpleSpecs(model.specs, unit.storage_gb, unit.ram_gb),
      advancedSpecs: advancedSpecGroups(model.specs),
    }
  }).filter((phone): phone is Phone => phone !== null)
  return [...newPhones, ...usedPhones]
}
