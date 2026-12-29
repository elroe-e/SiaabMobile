'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { Heart } from '../components/icons'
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
