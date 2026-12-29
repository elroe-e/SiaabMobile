'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Heart } from 'lucide-react'
import { categories, categoryOf, configuration, isDeal, productPath } from '../lib/categories'
import { brandLogo } from '../lib/brandLogos'
import { fullPhoneName } from '../lib/format'
import { useT } from '../i18n'
import type { Phone } from '../types'
import { useShop } from './state'

export function useMoney() {
  const t = useT()
  return (amount: number) => `${Math.round(amount).toLocaleString('en-US')} ${t("birr")}`
}

export function DealIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d="M1.34 12.1 12.1 5.87a.9.9 0 0 1 .7-.08l4.12 1.14a.97.97 0 0 1 .69 1.16l-.99 3.89a.9.9 0 0 1-.42.58L5.12 19.01a.85.85 0 0 1-1.17-.31l-2.92-5.43a.86.86 0 0 1 .31-1.17zm14.18-4.63a1.03 1.03 0 1 0 0 2.06 1.03 1.03 0 0 0 0-2.06z" /><path fill="none" stroke="currentColor" strokeWidth=".9" d="M17.56 6.89c1.22-.27 2.38-.35 2.96-.23 1.35.29 2.01 1.61 1.4 2.75-.39.74-1.19 1.01-2.02.82-1.72-.39-4.43-1.49-4.36-2.15" /></svg>
}
export function StarIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.35 14.65 9.1h8.1l-6.58 5.14 2.48 8.21L12 17.34l-6.65 5.11 2.48-8.21L1.25 9.1h8.1z" /></svg>
}

export function SaveButton({ product, label = false }: { product: Phone; label?: boolean }) {
  const t = useT()
  const { saved, toggleSaved, notify } = useShop()
  const on = saved.includes(product.id)
  const name = fullPhoneName(product.brand, product.model)
  return <button type="button" className={label ? 's-btn s-btn-quiet' : 's-heart'} aria-pressed={on} aria-label={label ? undefined : `${on ? t("Remove from saved items") : t("Save item")}: ${name}`}
    onClick={() => { toggleSaved(product.id); notify(on ? t("Removed from saved items") : t("Added to saved items")) }}><Heart size={label ? 17 : 16} />{label && (on ? t("Saved") : t("Save item"))}</button>
}

/** Adds one of a product to the cart, up to what the shop has. A sold-out product sends the customer to its page to ask. */
export function AddToCart({ product, gb = product.storageOptions[0]?.gb ?? 0 }: { product: Phone; gb?: number }) {
  const t = useT()
  const { cart, setQuantity, notify } = useShop()
  if (product.stock === 'out_of_stock') return <Link href={productPath(product)} className="s-btn s-btn-quiet">{t("Sold out")}</Link>
  const add = () => {
    const now = cart.find((line) => line.id === product.id && line.gb === gb)?.quantity ?? 0
    if (now >= product.stockCount) { notify(t("That is all we have in stock")); return }
    setQuantity(product.id, gb, now + 1)
    notify(t("Added to cart"))
  }
  return <button type="button" className="s-btn" onClick={add}>{t("Add to cart")}</button>
}

export function ProductCard({ product }: { product: Phone }) {
  const t = useT()
  const money = useMoney()
  const name = fullPhoneName(product.brand, product.model)
  const badge = isDeal(product) ? `${t("Save")} ${money(product.oldPrice! - product.price)}` : product.badges[0]
  return <article className="s-card">
    <Link href={productPath(product)} className="s-card-media"><img src={product.images[0]} alt={name} loading="lazy" />{product.example && <span className="s-example">{t("Example")}</span>}</Link>
    {badge && <span className="s-badge">{badge}</span>}
    <SaveButton product={product} />
    <div className="s-card-copy">
      <small>{product.brand}{configuration(product) && ` · ${configuration(product)}`}</small>
      <h3><Link href={productPath(product)}>{product.model}</Link></h3>
      <p className="s-price"><span>{money(product.price)}</span>{isDeal(product) && <del>{money(product.oldPrice!)}</del>}</p>
      <AddToCart product={product} />
    </div>
  </article>
}

export const ProductGrid = ({ products }: { products: Phone[] }) => <div className="s-grid">{products.map((item) => <ProductCard key={item.id} product={item} />)}</div>
export const ProductRail = ({ products }: { products: Phone[] }) => <div className="s-rail">{products.map((item) => <ProductCard key={item.id} product={item} />)}</div>

export function Section({ title, link, to, tinted = false, children }: { title: string; link?: string; to?: string; tinted?: boolean; children: ReactNode }) {
  return <section className={`s-section ${tinted ? 's-tinted' : ''}`}><div className="s-wrap"><div className="s-section-head"><h2>{title}</h2>{link && to && <Link href={to}>{link}</Link>}</div>{children}</div></section>
}

export function PageHead({ title, text, crumb }: { title: string; text?: string; crumb?: { label: string; to: string } }) {
  const t = useT()
  return <div className="s-page-head"><nav className="s-crumb" aria-label={t("Breadcrumb")}><Link href="/">{t("Home")}</Link>{crumb && <> / <Link href={crumb.to}>{crumb.label}</Link></>} / <span>{title}</span></nav><h1>{title}</h1>{text && <p>{text}</p>}</div>
}

export function Empty({ title, text, link, to }: { title: string; text: string; link: string; to: string }) {
  return <div className="s-panel s-empty"><h2>{title}</h2><p>{text}</p><Link href={to} className="s-btn">{link}</Link></div>
}

export function BrandGrid({ products, limit }: { products: Phone[]; limit?: number }) {
  const brands = [...new Set(products.map((item) => item.brand))]
  return <div className="s-brands">{brands.slice(0, limit).map((brand) => {
    const logo = brandLogo(brand)
    return <Link key={brand} href={`/all?brand=${encodeURIComponent(brand)}`}>{logo ? <svg viewBox="0 0 24 24" aria-hidden="true"><path d={logo.path} /></svg> : <b aria-hidden="true">{brand.charAt(0).toUpperCase()}</b>}<span>{brand}</span></Link>
  })}</div>
}

export const categoryLabel = (product: Phone) => categories.find((item) => item.key === categoryOf(product))!.label
