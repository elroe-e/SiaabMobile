import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { defaultStoreData } from '../context/StoreDataContext'
import { phones } from '../data/phones'
import { filledCategories, productPath } from '../lib/categories'
import { cartItems, cartTotal } from '../shop/state'
import type { Phone } from '../types'

let pathname = '/'
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

const phone = phones[0]!
const plain: Phone[] = phones.map((item) => { const copy = { ...item }; delete copy.oldPrice; return copy })
const tablet: Phone = { ...phone, id: 'tab', slug: 'tab', brand: 'Lenovo', model: 'Tab Plus', category: 'tablets' }
const open = (path: string, products: Phone[], upcomingPhones = defaultStoreData.upcomingPhones) => {
  pathname = path
  return render(<App initialPhones={products} initialStoreData={{ ...defaultStoreData, upcomingPhones }} />)
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined }))
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  window.scrollTo = () => undefined
})

describe('home page', () => {
  it('shows only categories that have a product, and hides empty deals and pre-orders', () => {
    open('/', plain, [])
    const grid = within(screen.getByRole('navigation', { name: 'Shop by category' }))
    expect(grid.getAllByRole('link').map((link) => link.textContent)).toEqual(['Phones', 'All products'])
    expect(within(screen.getByRole('navigation', { name: 'Explore' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['New arrivals'])
  })

  it('shows a category as soon as it has a product, and the strip in the agreed order', () => {
    open('/', [...phones, tablet])
    expect(within(screen.getByRole('navigation', { name: 'Shop by category' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Phones', 'Tablets', 'All products'])
    expect(within(screen.getByRole('navigation', { name: 'Explore' })).getAllByRole('link').map((link) => link.textContent)).toEqual(['Deals', 'New arrivals', 'Pre-orders'])
    expect(screen.queryByText(/buying guide/i)).not.toBeInTheDocument()
  })
})

describe('products and cart', () => {
  it('gives each product a page under its own category', () => {
    expect(filledCategories([tablet]).map((item) => item.key)).toEqual(['tablets'])
    expect([productPath(phone), productPath(tablet)]).toEqual([`/phones/${phone.slug}`, '/tablets/tab'])
    open('/phones/tab', [tablet])
    expect(screen.queryByRole('heading', { name: 'Lenovo Tab Plus' })).not.toBeInTheDocument()
  })

  it('prices the cart from the current catalog and the chosen storage, within stock', () => {
    const cart = [{ id: phone.id, gb: 512, quantity: 2 }, { id: phone.id, gb: 256, quantity: 99 }, { id: 'gone', gb: 128, quantity: 1 }]
    const items = cartItems(cart, phones)
    expect(items.map((item) => [item.gb, item.quantity, item.price])).toEqual([[512, 2, 92999], [256, phone.stockCount, 84999]])
    expect(cartTotal(items)).toBe(2 * 92999 + phone.stockCount * 84999)
  })

  it('adds to the cart and says the cart is not an order', async () => {
    const { unmount } = open('/phones/' + phone.slug, [phone])
    fireEvent.click(screen.getAllByRole('button', { name: 'Add to cart' })[0]!)
    unmount()
    open('/cart', [phone])
    expect(await screen.findByText(/This is not an order yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ask the shop on WhatsApp' })).toHaveAttribute('href', expect.stringContaining('https://wa.me/'))
  })

  it('survives broken saved data', () => {
    localStorage.setItem('siaab-cart-v1', '{"not":"a list"}')
    localStorage.setItem('siaab-saved-v1', 'nonsense')
    open('/cart', [phone])
    expect(screen.getByText('Your cart is empty')).toBeInTheDocument()
  })
})
