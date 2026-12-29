import { placeholderImages } from '../data/phones'
import type { StoreData } from '../context/StoreDataContext'
import { defaultStoreData } from '../context/StoreDataContext'
import type { Category, Phone, UpcomingPhone } from '../types'

const none = { display: '', camera: '', battery: '', storage: '', ram: '', chipset: '' }

/** The shop's own phones, copied by hand from the public pages of siaabmobile.com on 2026-12-29. Their photos could not be copied, so they show the site's stand-in drawing. */
export const shopPhones: Phone[] = [
  { id: 'xiaomi-14', slug: 'xiaomi-14', brand: 'Xiaomi', model: 'Xiaomi 14', price: 58000, color: { name: 'Black', hex: '#26282c' }, display: '6.36″', camera: '50 MP + 50 MP + 50 MP', battery: '4610 mAh, 90 W', chipset: 'Qualcomm Snapdragon 8 Gen 3 (4 nm)' },
  { id: 'xiaomi-13-ultra', slug: 'xiaomi-13-ultra', brand: 'Xiaomi', model: 'Xiaomi 13 ultra', price: 78000, color: { name: 'White', hex: '#e9e9e6' }, display: '6.73″, 120 Hz', camera: '50 MP + 50 MP + 50 MP + 50 MP', battery: '5000 mAh, 90 W', chipset: 'Qualcomm Snapdragon 8 Gen 2' },
].map(({ color, display, camera, battery, chipset, ...item }): Phone => ({
  ...item, tagline: '', currency: 'ETB', stock: 'low_stock', stockCount: 1, condition: 'new', warrantyMonths: 12, colors: [color],
  storageOptions: [{ gb: 512, price: item.price }], images: placeholderImages(item.slug, color.hex), badges: [], popular: 1, createdAt: '2026-11-01', tradeInEligible: true, fiveG: true, ram: 16,
  simpleSpecs: { display, camera, battery, storage: '512 GB', ram: '16 GB', chipset }, advancedSpecs: {},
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
export const examples: Phone[] = rows.map(([category, brand, model, price, oldPrice, configuration, image, about], index) => {
  const gb = Number(/^(\d+) GB$/.exec(configuration)?.[1] ?? 0)
  return {
    id: `example-${index}`, slug: `example-${index}`, example: true, category, brand, model, tagline: about, price, ...(oldPrice ? { oldPrice } : {}), currency: 'ETB',
    stock: 'in_stock', stockCount: 5, condition: 'new', warrantyMonths: 0, colors: [],
    storageOptions: gb >= 256 ? [{ gb, price }, { gb: gb * 2, price: price + 14000 }] : [{ gb, price }],
    ...(gb ? {} : { configuration }), images: [picture(image)], badges: [], popular: 100 - index, createdAt: `2026-12-${String(28 - index).padStart(2, '0')}`,
    tradeInEligible: false, fiveG: category === 'phones', ram: 0, simpleSpecs: { ...none, storage: gb ? configuration : '' }, advancedSpecs: {},
  }
})

const upcoming: UpcomingPhone[] = [['REDMAGIC', '10 Pro', 'phone-gaming', 105000], ['iQOO', '13', 'phone-graphite', 89500]].map(([brand, model, image, price]) => ({
  id: `example-${model}`, slug: `example-${model}`, brand: String(brand), model: String(model), expectedDate: 'Example', dateSort: '2027-01-01', teaser: 'An example of a phone that is on its way.',
  expectedPriceRange: `${Number(price).toLocaleString('en-US')} birr`, keyRumoredSpecs: ['256 GB'], image: picture(String(image)), notifyEnabled: true,
}))

/** The live site lists no upcoming phones today. */
export const storeData = (withExamples: boolean): StoreData => ({ ...defaultStoreData, upcomingPhones: withExamples ? upcoming : [] })
