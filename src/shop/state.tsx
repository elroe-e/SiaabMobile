'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { phones as samplePhones } from '../data/phones'
import type { Phone } from '../types'

export const PhoneContext = createContext<Phone[]>(samplePhones)
export const useProducts = () => useContext(PhoneContext)

export type CartLine = { id: string; gb: number; quantity: number }
type ShopState = {
  cart: CartLine[]
  saved: string[]
  setQuantity: (id: string, gb: number, quantity: number) => void
  toggleSaved: (id: string) => void
  toast: string
  notify: (text: string) => void
}

const ShopContext = createContext<ShopState | null>(null)
const CART_KEY = 'siaab-cart-v1'
const SAVED_KEY = 'siaab-saved-v1'

const isLine = (value: unknown): value is CartLine => {
  const line = value as CartLine | null
  return typeof line === 'object' && line !== null && typeof line.id === 'string' && typeof line.gb === 'number' && Number.isInteger(line.quantity) && line.quantity > 0
}
function read<T>(key: string, valid: (value: unknown) => value is T): T[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value.filter(valid) : []
  } catch { return [] }
}
const write = (key: string, value: unknown) => { try { window.localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage blocked: kept until the page closes */ } }

/** Cart and saved items, kept in this browser. Only ids are stored, so prices always come from the current catalog. */
export function ShopProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<CartLine[]>([])
  const [saved, setSaved] = useState<string[]>([])
  const [loaded, setLoaded] = useState(false)
  const [toast, setToast] = useState('')
  const timer = useRef(0)
  useEffect(() => {
    setCart(read(CART_KEY, isLine))
    setSaved(read(SAVED_KEY, (value): value is string => typeof value === 'string'))
    setLoaded(true)
  }, [])
  useEffect(() => { if (loaded) write(CART_KEY, cart) }, [cart, loaded])
  useEffect(() => { if (loaded) write(SAVED_KEY, saved) }, [saved, loaded])
  const notify = useCallback((text: string) => {
    setToast(text)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setToast(''), 2600)
  }, [])
  const setQuantity = useCallback((id: string, gb: number, quantity: number) => setCart((lines) => {
    const found = lines.some((line) => line.id === id && line.gb === gb)
    if (quantity <= 0) return lines.filter((line) => line.id !== id || line.gb !== gb)
    return found ? lines.map((line) => line.id === id && line.gb === gb ? { ...line, quantity } : line) : [...lines, { id, gb, quantity }]
  }), [])
  const toggleSaved = useCallback((id: string) => setSaved((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]), [])
  const value = useMemo(() => ({ cart, saved, setQuantity, toggleSaved, toast, notify }), [cart, saved, setQuantity, toggleSaved, toast, notify])
  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>
}

export function useShop() {
  const value = useContext(ShopContext)
  if (!value) throw new Error('useShop needs a ShopProvider above it.')
  return value
}

export type CartItem = { product: Phone; gb: number; quantity: number; price: number }
/** Cart lines with their current product and price; anything no longer sold is left out. */
export function cartItems(cart: CartLine[], products: Phone[]): CartItem[] {
  return cart.flatMap((line) => {
    const product = products.find((item) => item.id === line.id)
    const option = product?.storageOptions.find((item) => item.gb === line.gb)
    if (!product || !option || product.stock === 'out_of_stock') return []
    return [{ product, gb: line.gb, quantity: Math.min(line.quantity, Math.max(1, product.stockCount)), price: option.price }]
  })
}
export const cartTotal = (items: CartItem[]) => items.reduce((sum, item) => sum + item.price * item.quantity, 0)
export const cartCount = (items: CartItem[]) => items.reduce((sum, item) => sum + item.quantity, 0)
