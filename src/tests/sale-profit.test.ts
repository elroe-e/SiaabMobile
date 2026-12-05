// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { createDbClient } from '../lib/db/client'
import { profitTotals, saleProfit, saleRevenue } from '../lib/profit'
import { createTestDatabase } from './test-database'

type Client = ReturnType<typeof createDbClient>
const session = { current: null as null | { db: Client; profile: { id: string; role: 'owner' | 'staff' } } }
vi.mock('../lib/auth/session', () => ({ requireAdmin: async () => session.current }))

const inventoryRoute = await import('../../app/api/admin/inventory/route')
const salesRoute = await import('../../app/api/admin/sales/route')

let test: Awaited<ReturnType<typeof createTestDatabase>>
let owner: Client
let seller: Client
let ownerId: string
let sellerId: string

beforeAll(async () => {
  test = await createTestDatabase()
  ownerId = await test.addProfile('owner')
  sellerId = await test.addProfile('staff')
  owner = createDbClient({ id: ownerId, role: 'owner' })
  seller = createDbClient({ id: sellerId, role: 'staff' })
})
afterAll(async () => { await test.close() })

const as = (role: 'owner' | 'staff') => { session.current = role === 'owner' ? { db: owner, profile: { id: ownerId, role } } : { db: seller, profile: { id: sellerId, role } } }
const call = async (handler: (request: Request) => Promise<Response>, method: string, body?: unknown) => {
  const response = await handler(new Request('http://localhost/api', { method, headers: { 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }))
  return { status: response.status, body: await response.json() }
}
const addNewPhone = async (slug: string, costPrice?: number) => {
  const result = await call(inventoryRoute.POST, 'POST', {
    kind: 'new', brand: 'Samsung', model: slug, slug, specs: { chipset: 'X' }, specsReviewed: true, isPublished: true,
    variant: { ramGb: 8, storageGb: 256, colorName: 'Black', price: 50000, stockCount: 5, ...(costPrice !== undefined ? { costPrice } : {}) },
  })
  expect(result.status).toBe(201)
  const { data } = await owner.from('variants').select('id').eq('model_id', result.body.modelId).single()
  return data!.id as string
}
const sell = async (body: Record<string, unknown>) => {
  const result = await call(salesRoute.POST, 'POST', body)
  expect(result.status).toBe(200)
  return result.body.result as string
}
const salesFor = async (id: string) => ((await call(salesRoute.GET, 'GET')).body.sales as Record<string, unknown>[]).find((sale) => sale.id === id)

describe('profit math', () => {
  it('treats the sale price as the price of one phone', () => {
    expect(saleRevenue({ sale_price: 50000, quantity: 2 })).toBe(100000)
    expect(saleProfit({ sale_price: 50000, quantity: 2, unit_cost: 42000 })).toBe(16000)
    expect(saleProfit({ sale_price: 50000, quantity: 1, unit_cost: null })).toBeNull()
    expect(saleProfit({ sale_price: '40000', quantity: 1, unit_cost: '45000' })).toBe(-5000)
    expect(profitTotals([{ sale_price: 100, quantity: 1, unit_cost: 60 }, { sale_price: 100, quantity: 1 }])).toEqual({ profit: 40, missing: 1 })
  })
})

describe('bought-for price and profit on sales', () => {
  it('saves the cost with a new-phone sale, even when a seller records it, and shows profit to the owner only', async () => {
    as('owner')
    const variantId = await addNewPhone('profit-new', 42000)
    as('staff')
    const saleId = await sell({ action: 'sell_new', id: variantId, quantity: 2, price: 50000 })

    as('owner')
    expect(await salesFor(saleId)).toMatchObject({ sale_price: 50000, quantity: 2, unit_cost: 42000 })
    as('staff')
    const forSeller = await salesFor(saleId)
    expect(forSeller).toBeDefined()
    expect(forSeller).not.toHaveProperty('unit_cost')
    expect((await seller.from('admin_sale_costs').select('unit_cost').eq('id', saleId).single()).data).toEqual({ unit_cost: null })
  })

  it('keeps the profit of past sales when the cost is changed later', async () => {
    as('owner')
    const variantId = await addNewPhone('profit-edit', 30000)
    const saleId = await sell({ action: 'sell_new', id: variantId, quantity: 1, price: 40000 })
    expect((await call(inventoryRoute.PATCH, 'PATCH', { type: 'variant', id: variantId, costPrice: 35000 })).status).toBe(200)
    expect(await salesFor(saleId)).toMatchObject({ unit_cost: 30000 })
    const next = await sell({ action: 'sell_new', id: variantId, quantity: 1, price: 40000 })
    expect(await salesFor(next)).toMatchObject({ unit_cost: 35000 })
  })

  it('fills in sales made before the owner entered the cost', async () => {
    as('staff')
    const variantId = await addNewPhone('profit-late')
    const saleId = await sell({ action: 'sell_new', id: variantId, quantity: 1, price: 40000 })
    as('owner')
    expect(await salesFor(saleId)).toMatchObject({ unit_cost: null })
    expect((await call(inventoryRoute.PATCH, 'PATCH', { type: 'variant', id: variantId, costPrice: 33000 })).status).toBe(200)
    expect(await salesFor(saleId)).toMatchObject({ unit_cost: 33000 })
  })

  it('saves the cost with a used-phone sale', async () => {
    as('owner')
    const created = await call(inventoryRoute.POST, 'POST', {
      kind: 'used', brand: 'Apple', model: 'profit-used', slug: 'apple-profit-used', specs: { chipset: 'A' }, specsReviewed: true, isPublished: true,
      unit: { ramGb: 6, storageGb: 128, colorName: 'Black', grade: 'A', price: 30000, costPrice: 22000 },
    })
    expect(created.status).toBe(201)
    const saleId = await sell({ action: 'sell_used', id: created.body.unitId, price: 29000 })
    expect(await salesFor(saleId)).toMatchObject({ unit_cost: 22000 })
  })

  it('keeps the bought-for price away from sellers', async () => {
    as('owner')
    const variantId = await addNewPhone('profit-private', 41000)
    const ownerView = (await call(inventoryRoute.GET, 'GET')).body.variants.find((row: { id: string }) => row.id === variantId)
    expect(ownerView).toMatchObject({ cost_price: 41000 })

    as('staff')
    const sellerView = (await call(inventoryRoute.GET, 'GET')).body.variants.find((row: { id: string }) => row.id === variantId)
    expect(sellerView).toBeDefined()
    expect(sellerView).not.toHaveProperty('cost_price')
    expect((await call(inventoryRoute.PATCH, 'PATCH', { type: 'variant', id: variantId, costPrice: 1 })).status).toBe(403)
    expect((await seller.from('variants').update({ cost_price: 1 }).eq('id', variantId)).error?.message).toMatch(/Only an owner/)
    const sale = await sell({ action: 'sell_new', id: variantId, quantity: 1, price: 50000 })
    expect((await seller.from('sales').update({ unit_cost: 1 }).eq('id', sale)).error?.message).toMatch(/Only an owner/)
    const added = await call(inventoryRoute.POST, 'POST', {
      kind: 'new', brand: 'Samsung', model: 'profit-seller', slug: 'samsung-profit-seller', specs: {}, specsReviewed: false, isPublished: false,
      variant: { ramGb: 8, storageGb: 128, colorName: 'Blue', price: 20000, stockCount: 1, costPrice: 15000 },
    })
    expect(added.status).toBe(403)
  })
})
