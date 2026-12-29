import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { BatteryCharging, Camera, ChevronDown, Cpu, HardDrive, Monitor, Phone as PhoneIcon, Share2, Smartphone } from 'lucide-react'
import { useStoreData } from '../context/StoreDataContext'
import type { Phone, SpecMode } from '../types'
import { useT } from '../i18n'

/** A tel: link with the spaces and dashes taken out of a shop number. */
export const telLink = (number: string) => `tel:${number.replace(/[^\d+]/g, '')}`

/** Round call button in the corner; many customers phone rather than use WhatsApp. */
export function FloatingCall() {
  const t = useT()
  const pathname = usePathname()
  const { shop } = useStoreData()
  const onProductPage = pathname.split('/').length > 2
  const number = shop.phones[0]
  // At the top of the home page a phone has no free corner: the button would cover Pre-orders.
  const [atTop, setAtTop] = useState(true)
  useEffect(() => {
    const update = () => setAtTop(window.scrollY < 120)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [pathname])
  if (!number) return null
  return <a className={`floating-call ${onProductPage ? 'floating-call-product' : ''} ${pathname === '/' && atTop ? 'floating-call-top' : ''}`} href={telLink(number)} aria-label={`${t("Call the shop")} ${number}`}><PhoneIcon size={24} /></a>
}

export function ShareButton({ title, url }: { title: string; url: string }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = `${title} at Siaab Mobile`
  const share = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try { await navigator.share({ title, text, url }) } catch { /* the person closed the share sheet */ }
      return
    }
    setOpen((current) => !current)
  }
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); window.setTimeout(() => setCopied(false), 2000) } catch { setCopied(false) }
  }
  return <div className="share-wrap">
    <button type="button" className="button button-outline button-large" onClick={() => void share()} aria-expanded={open}><Share2 size={17} />{t("Share")}</button>
    {open && <div className="share-menu" role="group" aria-label={t("Share this phone")}>
      <a href={`https://wa.me/?text=${encodeURIComponent(`${text}
${url}`)}`} target="_blank" rel="noreferrer">{t("WhatsApp")}</a>
      <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{t("Telegram")}</a>
      <button type="button" onClick={() => void copy()}>{copied ? t("Link copied") : t("Copy link")}</button>
    </div>}
  </div>
}

const statusLabel = { in_stock: 'In stock', low_stock: 'Only a few left', out_of_stock: 'Sold out' }
export function StockBadge({ stock, count }: { stock: Phone['stock']; count?: number }) {
  const t = useT()
  const label = stock === 'out_of_stock' ? t(statusLabel.out_of_stock) : count === undefined ? t(statusLabel[stock]) : count < 10 ? `${count} ${t('in stock')}` : t(statusLabel.in_stock)
  return <span className={`stock-badge stock-${stock}`}><span />{label}</span>
}

export function SpecSwitcher({ mode, onChange }: { mode: SpecMode; onChange: (mode: SpecMode) => void }) {
  const t = useT()
  const ref = useRef<HTMLDivElement>(null)
  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const next = mode === 'simple' ? 'advanced' : 'simple'
    onChange(next)
    ref.current?.querySelector<HTMLButtonElement>(`[data-mode="${next}"]`)?.focus()
  }
  return <div ref={ref} className="spec-switcher" role="radiogroup" aria-label={t("Specification detail level")} onKeyDown={onKeyDown}>
    {(['simple', 'advanced'] as const).map((value) => <button key={value} data-mode={value} type="button" role="radio" aria-checked={mode === value} tabIndex={mode === value ? 0 : -1} onClick={() => onChange(value)}>{value === 'simple' ? t("Simple") : t("Advanced")}</button>)}
  </div>
}

const specIcons = { display: Monitor, camera: Camera, battery: BatteryCharging, storage: HardDrive, ram: Cpu, chipset: Smartphone } as const
const specLabels: Record<string, string> = { display: 'Display', camera: 'Camera', battery: 'Battery', storage: 'Storage', ram: 'RAM', chipset: 'Chipset' }

export function KeySpecs({ phone, mode }: { phone: Phone; mode: SpecMode }) {
  const t = useT()
  // A phone without advanced specifications always shows its simple ones.
  if (mode === 'simple' || Object.keys(phone.advancedSpecs).length === 0) {
    // Blank specs are left out rather than shown as "Not specified".
    return <div className="key-spec-grid">{Object.entries(phone.simpleSpecs).filter(([, value]) => value && value !== 'Not specified').map(([key, value]) => {
      const Icon = specIcons[key as keyof typeof specIcons]
      return <div className="key-spec" key={key}><Icon size={16} /><span>{specLabels[key] ? t(specLabels[key]) : key}</span><strong>{value}</strong></div>
    })}</div>
  }
  return <div className="card-advanced-specs">{Object.entries(phone.advancedSpecs).slice(0, 3).map(([group, specs]) => <div key={group}><span>{group}</span><strong>{Object.entries(specs).slice(0, 2).map(([key, value]) => `${key}: ${value}`).join(' · ')}</strong></div>)}</div>
}

export function AdvancedSpecs({ phone }: { phone: Phone }) {
  const t = useT()
  const groups = Object.entries(phone.advancedSpecs)
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<string[]>(groups.map(([group]) => group))
  const visible = groups.map(([group, specs]) => [group, Object.entries(specs).filter(([key, value]) => `${group} ${key} ${value}`.toLowerCase().includes(query.toLowerCase()))] as const).filter(([, specs]) => specs.length)
  const allOpen = visible.length > 0 && visible.every(([group]) => expanded.includes(group))
  return <div className="advanced-spec-panel">
    <div className="advanced-spec-toolbar"><label><span className="sr-only">{t("Search specifications")}</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search specifications")} /></label><button className="text-button" type="button" onClick={() => setExpanded(allOpen ? [] : visible.map(([group]) => group))}>{allOpen ? t("Collapse all") : t("Expand all")}</button></div>
    <div className="advanced-spec-grid">{visible.map(([group, specs]) => <section className="spec-group" key={group}>
      <button type="button" className="spec-group-toggle" aria-expanded={expanded.includes(group)} onClick={() => setExpanded((current) => current.includes(group) ? current.filter((item) => item !== group) : [...current, group])}><span>{group}</span><ChevronDown size={17} /></button>
      {expanded.includes(group) && <dl>{specs.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
    </section>)}</div>
  </div>
}
