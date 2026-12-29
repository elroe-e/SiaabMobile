import type { Category, Phone } from '../types'

export const categories: { key: Category; label: string; title: string; text: string }[] = [
  { key: 'phones', label: 'Phones', title: 'Phones', text: 'Find a flagship, a camera phone or an everyday phone within your budget.' },
  { key: 'tablets', label: 'Tablets', title: 'Tablets', text: 'Tablets for streaming, study, drawing and work.' },
  { key: 'laptops', label: 'Laptops', title: 'Laptops', text: 'Laptops for school, work, creative projects and gaming.' },
  { key: 'wearables', label: 'Wearables', title: 'Wearables', text: 'Smartwatches, fitness bands and activity trackers.' },
  { key: 'games', label: 'Games', title: 'Games', text: 'Consoles, controllers and games.' },
  { key: 'phone-accessories', label: 'Phone accessories', title: 'Phone accessories', text: 'Cases, chargers, power banks and earbuds.' },
  { key: 'computer-accessories', label: 'Computer accessories', title: 'Computer accessories', text: 'Keyboards, mice, hubs and other laptop accessories.' },
]

/** The shop database holds only phones so far, so a product without a category is a phone. */
export const categoryOf = (product: Phone): Category => product.category ?? 'phones'
export const isCategory = (value: string | undefined): value is Category => categories.some((item) => item.key === value)
export const productPath = (product: Phone) => `/${categoryOf(product)}/${product.slug}`

/** Categories that have at least one product, in menu order. The others stay hidden until they do. */
export const filledCategories = (products: Phone[]) => categories.filter((item) => products.some((product) => categoryOf(product) === item.key))

export const isDeal = (product: Phone) => product.oldPrice !== undefined && product.oldPrice > product.price && product.stock !== 'out_of_stock'

/** The line under the brand on a card: what tells two versions of a product apart. */
export function configuration(product: Phone, gb = product.storageOptions[0]?.gb ?? 0): string {
  if (product.configuration) return product.configuration
  const storage = gb >= 1024 ? `${gb / 1024} TB` : `${gb} GB`
  return [gb ? storage : '', product.ram ? `${product.ram} GB RAM` : ''].filter(Boolean).join(' · ')
}

/** Pictures of the categories; the test copy serves them from another folder. */
export const shopImage = (name: string) => `${process.env.NEXT_PUBLIC_SHOP_IMAGES ?? '/shop/'}${name}.webp`
