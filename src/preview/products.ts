import type { Category, UpcomingPhone } from '../types'

/** One product of the test copy, as the admin and the shop's own code read it from the database. */
export type SeedProduct = {
  id: string; example: boolean; category: Category; brand: string; model: string; slug: string; about: string; specs: Record<string, unknown>; createdAt: string
  color: string; colorHex: string; sizes: { ramGb: number; storageGb: number; price: number; oldPrice?: number; stock: number }[]
  /** Kept beside the row because the database has no box for them. */
  configuration?: string; image?: string; popular: number
}

/** The shop's own phones, copied by hand from the public pages of siaabmobile.com on 2026-12-29. Their photos could not be copied, so they show the site's stand-in drawing. */
const shopProducts: SeedProduct[] = [
  { slug: 'xiaomi-14', model: 'Xiaomi 14', price: 58000, color: 'Black', colorHex: '#26282c', cameras: 3, specs: { display: { sizeInches: 6.36 }, batteryMah: 4610, chargingWatts: 90, chipset: 'Qualcomm Snapdragon 8 Gen 3 (4 nm)', fiveG: true } },
  { slug: 'xiaomi-13-ultra', model: 'Xiaomi 13 ultra', price: 78000, color: 'White', colorHex: '#e9e9e6', cameras: 4, specs: { display: { sizeInches: 6.73, refreshRateHz: 120 }, batteryMah: 5000, chargingWatts: 90, chipset: 'Qualcomm Snapdragon 8 Gen 2', fiveG: true } },
].map(({ price, cameras, specs, ...item }) => ({
  ...item, id: item.slug, example: false, category: 'phones', brand: 'Xiaomi', about: '', createdAt: '2026-11-01', popular: 1,
  specs: { ...specs, rearCamera: Array.from({ length: cameras }, (_, index) => ({ name: index ? `Camera ${index + 1}` : 'Main', megapixels: 50 })) },
  sizes: [{ ramGb: 16, storageGb: 512, price, stock: 1 }],
}))

const picture = (name: string) => `./examples/${name}.webp`
type Row = [category: Category, brand: string, model: string, price: number, oldPrice: number, configuration: string, image: string, about: string]
const rows: Row[] = [
  ['phones', 'Apple', 'iPhone 16 Pro', 148000, 160000, '256 GB', 'apple', 'A premium iPhone for photography, video and everyday work.'],
  ['phones', 'Samsung', 'Galaxy S25 Ultra', 144000, 160000, '256 GB', 'samsung', 'A large Galaxy with a stylus and a long-reach camera.'],
  ['phones', 'vivo', 'X200 Pro', 116000, 128000, '512 GB', 'vivo', 'A camera phone for portraits and zoom.'],
  ['phones', 'TECNO', 'Camon 40 Pro 5G', 43000, 48000, '256 GB', 'phone-emerald', 'A camera-focused phone for portraits, clips and everyday apps.'],
  ['phones', 'Infinix', 'Note 50 Pro', 41500, 0, '256 GB', 'phone-lilac', 'A large screen for streaming, social apps and casual games.'],
  ['phones', 'POCO', 'X7 Pro', 47500, 0, '256 GB', 'phone-graphite', 'A fast phone with space for games and downloads.'],
  ['tablets', 'Apple', 'iPad (A16)', 62000, 67000, '128 GB', 'tablet', 'An everyday iPad for class notes, browsing and entertainment.'],
  ['tablets', 'Samsung', 'Galaxy Tab A9+', 29500, 0, '64 GB', 'tablet', 'A tablet for streaming, browsing and video calls.'],
  ['laptops', 'Lenovo', 'Yoga Slim 7', 124000, 132000, '16 GB RAM · 512 GB SSD', 'laptop-silver', 'A slim laptop for travel, everyday work and creative projects.'],
  ['laptops', 'Apple', 'MacBook Air 13-inch (M4)', 158000, 0, '16 GB RAM · 256 GB SSD', 'laptop-pearl', 'A light laptop for study and work.'],
  ['laptops', 'HP', 'ProBook 440 G11', 93500, 0, '16 GB RAM · 512 GB SSD', 'laptop-business', 'A business laptop for coursework, office tools and video calls.'],
  ['wearables', 'Apple', 'Watch Series 10', 36500, 40500, '42 mm · GPS', 'wearable', 'A smartwatch for workouts and notifications. Needs an iPhone.'],
  ['wearables', 'Xiaomi', 'Smart Band 9', 6200, 0, 'Fitness tracker', 'wearable', 'A light band for steps, workouts and everyday activity.'],
  ['games', 'Sony', 'PlayStation 5 Slim', 99800, 108000, 'Disc edition', 'console-white', 'A PlayStation console with a disc drive.'],
  ['games', 'Microsoft', 'Xbox Series X', 96000, 0, '1 TB SSD', 'console-black', 'An Xbox console for digital and disc games.'],
  ['games', 'Sony', 'DualSense Wireless Controller', 12100, 0, 'PlayStation 5 controller', 'controllers', 'A replacement or extra wireless controller.'],
  ['phone-accessories', 'Samsung', 'Galaxy Buds FE', 7800, 8900, 'Wireless earbuds', 'buds', 'Compact earbuds for calls and listening on the go.'],
  ['phone-accessories', 'Anker', 'Magnetic Power Bank', 5400, 0, '5,000 mAh · USB-C', 'power', 'Pocket-sized backup power.'],
  ['phone-accessories', 'Anker', 'USB-C Charging Adapter', 4600, 0, '65 W · USB-C', 'charger', 'A compact adapter for phones, tablets and small laptops.'],
  ['computer-accessories', 'Logitech', 'Pebble 2 Combo', 7600, 0, 'Keyboard and mouse', 'computer-kit', 'A compact keyboard and mouse set.'],
]

/** Made-up stock from the design file, so every part of the test copy can be tried. Each one is marked "Example". */
const exampleProducts: SeedProduct[] = rows.map(([category, brand, model, price, oldPrice, configuration, image, about], index) => {
  const laptop = /^(\d+) GB RAM · (\d+) GB SSD$/.exec(configuration)
  const storageGb = Number(laptop?.[2] ?? /^(\d+) GB$/.exec(configuration)?.[1] ?? 0)
  const ramGb = Number(laptop?.[1] ?? (storageGb ? 8 : 0))
  const size = { ramGb, storageGb, price, ...(oldPrice ? { oldPrice } : {}), stock: 5 }
  return {
    id: `example-${index}`, slug: `example-${index}`, example: true, category, brand, model, about, specs: {}, createdAt: `2026-12-${String(28 - index).padStart(2, '0')}`,
    color: 'Unspecified', colorHex: '#777777', sizes: category === 'phones' && storageGb ? [size, { ramGb, storageGb: storageGb * 2, price: price + 14000, stock: 3 }] : [size],
    ...(storageGb ? {} : { configuration }), image: picture(image), popular: 100 - index,
  }
})

export const seedProducts = [...shopProducts, ...exampleProducts]

export const exampleUpcoming: UpcomingPhone[] = [['REDMAGIC', '10 Pro', 'phone-gaming', 105000], ['iQOO', '13', 'phone-graphite', 89500]].map(([brand, model, image, price]) => ({
  id: `example-${model}`, slug: `example-${model}`, brand: String(brand), model: String(model), expectedDate: 'Example', dateSort: '2027-01-01', teaser: 'An example of a phone that is on its way.',
  expectedPriceRange: `${Number(price).toLocaleString('en-US')} birr`, keyRumoredSpecs: ['256 GB'], image: picture(String(image)), notifyEnabled: true,
}))
