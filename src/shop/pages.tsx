'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ChevronDown, Heart, Minus, PhoneCall, Plus, Repeat, ShoppingCart } from '../components/icons'
import { telLink } from '../components/Storefront'
import { useStoreData } from '../context/StoreDataContext'
import { useT } from '../i18n'
import { configuration, productPath } from '../lib/categories'
import { fullPhoneName } from '../lib/format'
import { createWhatsAppUrl } from '../lib/whatsapp'
import type { Phone } from '../types'
import { Empty, PageHead, ProductGrid, categoryLabel, useMoney } from './parts'
import { cartCount, cartItems, cartTotal, useProducts, useShop } from './state'

/** The cart is a list to take to the shop. It never places an order: online payment and delivery are a later step. */
export function CartPage() {
  const t = useT()
  const money = useMoney()
  const products = useProducts()
  const { cart, setQuantity } = useShop()
  const { shop } = useStoreData()
  const items = cartItems(cart, products)
  if (!items.length) return <div className="s-wrap s-page"><PageHead title={t("Your cart")} /><Empty title={t("Your cart is empty")} text={t("Products you add will appear here.")} link={t("All products")} to="/all" /></div>
  const total = cartTotal(items)
  const list = items.map((item) => `${item.quantity} × ${fullPhoneName(item.product.brand, item.product.model)}${configuration(item.product, item.gb) ? ` (${configuration(item.product, item.gb)})` : ''}: ${(item.price * item.quantity).toLocaleString('en-US')} birr`).join('\n')
  const ask = createWhatsAppUrl(`Hello ${shop.name}, are these available?\n${list}\nTotal: ${total.toLocaleString('en-US')} birr`, shop.whatsapp[0])
  return <div className="s-wrap s-page"><PageHead title={t("Your cart")} />
    <div className="s-cart">
      <ul>{items.map(({ product, gb, quantity, price }) => {
        const name = fullPhoneName(product.brand, product.model)
        return <li key={`${product.id}-${gb}`}>
          <Link href={productPath(product)} className="s-thumb"><img src={product.images[0]} alt="" /></Link>
          <div className="s-cart-item"><h2><Link href={productPath(product)}>{name}</Link></h2><p>{configuration(product, gb)}</p><p>{money(price)} {t("each")}</p></div>
          <strong>{money(price * quantity)}</strong>
          <div className="s-cart-controls" role="group" aria-label={name}><span className="s-stepper"><button type="button" aria-label={t("Decrease quantity")} onClick={() => setQuantity(product.id, gb, quantity - 1)}><Minus size={15} /></button><output>{quantity}</output><button type="button" aria-label={t("Increase quantity")} disabled={quantity >= product.stockCount} onClick={() => setQuantity(product.id, gb, quantity + 1)}><Plus size={15} /></button></span><button type="button" className="s-link" onClick={() => setQuantity(product.id, gb, 0)}>{t("Remove")}</button></div>
        </li>
      })}</ul>
      <aside className="s-panel"><h2>{t("Summary")}</h2><dl><div><dt>{t("Items")}</dt><dd>{cartCount(items)}</dd></div><div><dt>{t("Total")}</dt><dd>{money(total)}</dd></div></dl>
        <p>{t("This is not an order yet. Ask the shop to confirm your items, then pay in the shop.")}</p>
        <a href={ask} target="_blank" rel="noreferrer" className="s-btn">{t("Ask the shop on WhatsApp")}</a>
        <a href={telLink(shop.phones[0] ?? '')} className="s-btn s-btn-quiet"><PhoneCall size={16} />{t("Call the shop")}</a>
      </aside>
    </div>
  </div>
}

export function SavedPage() {
  const t = useT()
  const { saved } = useShop()
  const items = useProducts().filter((item) => saved.includes(item.id))
  return <div className="s-wrap s-page"><PageHead title={t("Saved items")} />{items.length ? <ProductGrid products={items} /> : <Empty title={t("Nothing saved yet")} text={t("Tap the heart on a product to add it here.")} link={t("All products")} to="/all" />}</div>
}

export function AccountPage() {
  const t = useT()
  const products = useProducts()
  const { cart, saved } = useShop()
  return <div className="s-wrap s-page"><PageHead title={t("Account")} />
    <div className="s-panel s-account"><h2>{t("Customer accounts are not open yet")}</h2><p>{t("Your cart and saved items are kept on this device. You do not need an account to use them.")}</p></div>
    <div className="s-tiles">
      <Link href="/saved"><Heart size={20} /><span>{t("Saved items")}<small>{products.filter((item) => saved.includes(item.id)).length}</small></span></Link>
      <Link href="/cart"><ShoppingCart size={20} /><span>{t("Cart")}<small>{cartCount(cartItems(cart, products))}</small></span></Link>
      <Link href="/trade-in"><Repeat size={20} /><span>{t("Trade-in")}</span></Link>
      <Link href="/contact"><PhoneCall size={20} /><span>{t("Contact")}</span></Link>
    </div>
  </div>
}

const questions: [string, string][] = [
  ['Are your phones genuine?', 'Yes. We carefully source our phones and check each device before it reaches the shelf. Ask our team about a specific model any time.'],
  ['Does every phone include a warranty?', 'Most new devices include a 12-month shop warranty. Refurbished devices have a clearly noted warranty period on their product page.'],
  ['Can I trade in a phone that is not listed?', 'Absolutely. Select “Other / not listed” in the estimator and send us a few details. Our team will help with a manual quote.'],
  ['How can I pay for my phone?', 'We do not accept online payments. Pay in person at our shop after checking your chosen phone with our team.'],
  ['Can you deliver?', 'Call or message us to confirm current delivery options and charges for your area.'],
]
export function HelpPage() {
  const t = useT()
  return <div className="s-wrap s-page"><PageHead title={t("Help")} text={t("Still unsure? Call us, message us or visit us in store.")} /><div className="s-panel s-faq">{questions.map(([question, answer], index) => <details key={question} open={index === 0}><summary>{t(question)}<ChevronDown size={18} /></summary><p>{t(answer)}</p></details>)}</div><p><Link href="/contact" className="s-btn">{t("Contact")}</Link></p></div>
}

export function ComparePage() {
  const t = useT()
  const money = useMoney()
  const router = useRouter()
  const query = useSearchParams()
  const products = useProducts()
  const [first, second] = ['a', 'b'].map((key) => products.find((item) => item.slug === query.get(key)))
  const [touched, setTouched] = useState(false)
  if (!products.length) return <div className="s-wrap s-page"><PageHead title={t("Compare products")} /><Empty title={t("Nothing here yet")} text={t("Products appear here as soon as the shop adds them.")} link={t("Home")} to="/" /></div>
  const pick = (key: 'a' | 'b', slug: string) => {
    setTouched(true)
    const next = new URLSearchParams(query)
    next.set(key, slug)
    router.replace(`/compare?${next}`, { scroll: false })
  }
  const known = (value: string) => value && value !== 'Not specified' ? value : '–'
  const rows: { label: string; of: (item: Phone) => string; better?: (a: Phone, b: Phone) => number }[] = [
    { label: 'Price', of: (item) => money(item.price), better: (a, b) => b.price - a.price },
    { label: 'Category', of: (item) => t(categoryLabel(item)) },
    { label: 'Storage', of: (item) => known(item.simpleSpecs.storage), better: (a, b) => (a.storageOptions[0]?.gb && b.storageOptions[0]?.gb ? a.storageOptions[0].gb - b.storageOptions[0].gb : 0) },
    { label: 'RAM', of: (item) => known(item.simpleSpecs.ram), better: (a, b) => (a.ram && b.ram ? a.ram - b.ram : 0) },
    { label: 'Display', of: (item) => known(item.simpleSpecs.display) },
    { label: 'Camera', of: (item) => known(item.simpleSpecs.camera) },
    { label: 'Battery', of: (item) => known(item.simpleSpecs.battery) },
    { label: 'Chipset', of: (item) => known(item.simpleSpecs.chipset) },
  ]
  const chooser = (key: 'a' | 'b', value: Phone | undefined, other: Phone | undefined) => <label>{key === 'a' ? t("First product") : t("Second product")}<select value={value?.slug ?? ''} onChange={(event) => pick(key, event.target.value)}><option value="" disabled>{t("Choose a product")}</option>{products.filter((item) => item.id !== other?.id).map((item) => <option key={item.id} value={item.slug}>{fullPhoneName(item.brand, item.model)}</option>)}</select></label>
  return <div className="s-wrap s-page"><PageHead title={t("Compare products")} text={t("See two products side by side. Green marks the lower price, or more storage or memory.")} />
    <div className="s-panel s-filters">{chooser('a', first, second)}{chooser('b', second, first)}</div>
    <div aria-live={touched ? 'polite' : 'off'}>{first && second && <div className="s-compare"><table><thead><tr><th scope="col"><span className="sr-only">{t("Feature")}</span></th>{[first, second].map((item) => <th scope="col" key={item.id}><img src={item.images[0]} alt="" /><Link href={productPath(item)}>{fullPhoneName(item.brand, item.model)}</Link></th>)}</tr></thead><tbody>{rows.filter((row) => row.of(first) !== '–' || row.of(second) !== '–').map((row) => {
      const gap = row.better?.(first, second) ?? 0
      return <tr key={row.label}><th scope="row">{t(row.label)}</th><td className={gap > 0 ? 'is-better' : ''}>{row.of(first)}</td><td className={gap < 0 ? 'is-better' : ''}>{row.of(second)}</td></tr>
    })}</tbody></table></div>}</div>
  </div>
}
