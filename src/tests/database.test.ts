// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDbClient } from '../lib/db/client'
import { createTestDatabase } from './test-database'
import { checkSelling } from '../../scripts/check-database.mjs'

let test: Awaited<ReturnType<typeof createTestDatabase>>
let owner: ReturnType<typeof createDbClient>
let seller: ReturnType<typeof createDbClient>
const publicDb = createDbClient()

beforeAll(async () => {
  test = await createTestDatabase()
  owner = createDbClient({ id: await test.addProfile('owner'), role: 'owner' })
  seller = createDbClient({ id: await test.addProfile('staff'), role: 'staff' })
})
afterAll(async () => { await test.close() })

async function addPhone(db: ReturnType<typeof createDbClient>, kind: 'new' | 'used', slug: string, unit: Record<string, unknown> = {}) {
  const { data, error } = await db.rpc('create_inventory', {
    p_model: { brand: 'Samsung', name: slug, slug, status: 'available', specs: { chipset: 'X' }, specsReviewed: true, published: true },
    p_kind: kind,
    p_variant: kind === 'new' ? { ramGb: 8, storageGb: 256, colorName: 'Black', price: 50000, stockCount: 3 } : null,
    p_unit: kind === 'used' ? { ramGb: 8, storageGb: 128, colorName: 'Blue', grade: 'A', price: 30000, ...unit } : null,
  })
  if (error) throw new Error(error.message)
  return data as { modelId: string; unitId: string | null }
}

describe('database setup', () => {
  it('creates the schema once and fills the trade-in price list', async () => {
    const { count } = await publicDb.from('trade_in_values').select('id', { count: 'exact', head: true })
    expect(count).toBeGreaterThan(100)
    const { data } = await publicDb.from('public_shop_settings').select('name,phone').maybeSingle()
    expect(data).toMatchObject({ name: 'Siaab Mobile' })
  })
})

describe('query builder on real SQL', () => {
  it('embeds related rows, filters, orders and counts like the old client', async () => {
    const { modelId } = await addPhone(owner, 'new', 'galaxy-a')
    const { data, error } = await owner.from('variants').select('id,price,stock_count,phone_models(name,brands(name))').eq('model_id', modelId).order('price', { ascending: false })
    expect(error).toBeNull()
    expect(data).toEqual([expect.objectContaining({ price: 50000, stock_count: 3, phone_models: { name: 'galaxy-a', brands: { name: 'Samsung' } } })])
    const { data: one } = await owner.from('phone_models').select('id,slug').eq('slug', 'galaxy-a').single()
    expect(one).toMatchObject({ id: modelId })
    const { error: none } = await owner.from('phone_models').select('id').eq('slug', 'no-such-phone').single()
    expect(none?.message).toMatch(/no\) rows/)
    expect((await owner.from('phone_models').select('id').eq('slug', 'no-such-phone').maybeSingle()).data).toBeNull()
  })

  it('inserts, upserts, updates and deletes with parameters, never by string building', async () => {
    const values = { brand_text: 'Test', model_text: "O'Brien 1", storage_gb: 64, base_value: 1000 }
    expect((await owner.from('trade_in_values').upsert(values, { onConflict: 'brand_text,model_text,storage_gb' })).error).toBeNull()
    expect((await owner.from('trade_in_values').upsert({ ...values, base_value: 1500 }, { onConflict: 'brand_text,model_text,storage_gb' })).error).toBeNull()
    const { data } = await owner.from('trade_in_values').select('base_value').eq('model_text', "O'Brien 1").single()
    expect(data?.base_value).toBe(1500)
    await owner.from('trade_in_values').update({ is_active: false }).eq('model_text', "O'Brien 1")
    expect((await publicDb.from('public_trade_in_values').select('id').eq('model_text', "O'Brien 1")).data).toEqual([])
    await owner.from('trade_in_values').delete().eq('model_text', "O'Brien 1")
    expect((await owner.from('trade_in_values').select('id').eq('model_text', "O'Brien 1")).data).toEqual([])
  })

  it('refuses unsafe names and updates without a filter', async () => {
    expect((await owner.from('variants').select('id; drop table sales').limit(1)).error?.message).toMatch(/Invalid database name/)
    expect((await owner.from('variants').update({ price: 1 })).error?.message).toMatch(/Refusing to update every row/)
  })
})

describe('permissions the database still enforces', () => {
  it('hides cost price, IMEI and private notes from sellers', async () => {
    const { unitId } = await addPhone(owner, 'used', 'pixel-used', { costPrice: 20000, imei: '123456789012345', notesInternal: 'cracked box' })
    const asOwner = await owner.from('admin_used_units').select('cost_price,imei,notes_internal').eq('id', unitId).single()
    expect(asOwner.data).toEqual({ cost_price: 20000, imei: '123456789012345', notes_internal: 'cracked box' })
    const asSeller = await seller.from('admin_used_units').select('cost_price,imei,notes_internal').eq('id', unitId).single()
    expect(asSeller.data).toEqual({ cost_price: null, imei: null, notes_internal: '' })
  })

  it('stops sellers setting private used-phone fields', async () => {
    const { error } = await seller.rpc('create_inventory', {
      p_model: { brand: 'Apple', name: 'iPhone used', slug: 'iphone-used', status: 'available', specsReviewed: true, published: true },
      p_kind: 'used',
      p_unit: { ramGb: 6, storageGb: 128, colorName: 'Black', grade: 'B', price: 40000, costPrice: 1 },
    })
    expect(error?.message).toMatch(/Only an owner can set private used-phone fields/)
  })

  it('records a sale, lowers stock, and lets only the owner undo it after 24 hours', async () => {
    const { modelId } = await addPhone(seller, 'new', 'redmi-note')
    const { data: variant } = await seller.from('variants').select('id').eq('model_id', modelId).single()
    const { data: saleId, error } = await seller.rpc('sell_variant', { p_variant_id: variant!.id, p_quantity: 2, p_sale_price: 50000 })
    expect(error).toBeNull()
    expect((await seller.from('variants').select('stock_count').eq('id', variant!.id).single()).data?.stock_count).toBe(1)
    expect((await seller.rpc('sell_variant', { p_variant_id: variant!.id, p_quantity: 5, p_sale_price: 50000 })).error?.message).toMatch(/Not enough stock/)
    await test.pg.query("update public.sales set sold_at = now() - interval '2 days' where id = $1", [saleId])
    expect((await seller.rpc('undo_sale', { p_sale_id: saleId })).error?.message).toMatch(/Only an owner can undo a sale after 24 hours/)
    expect((await owner.rpc('undo_sale', { p_sale_id: saleId })).error).toBeNull()
    expect((await owner.from('variants').select('stock_count').eq('id', variant!.id).single()).data?.stock_count).toBe(3)
  })

  it('refuses sales from the public site and logs who changed inventory', async () => {
    expect((await publicDb.rpc('sell_variant', { p_variant_id: '00000000-0000-0000-0000-000000000000', p_quantity: 1, p_sale_price: 1 })).error?.message).toMatch(/Not authorized/)
    const { data } = await owner.from('audit_log').select('user_id,table_name').eq('table_name', 'variants').limit(1)
    expect(data?.[0]?.user_id).toBeTruthy()
  })

  it('accepts public requests but slows down floods from one contact', async () => {
    for (let index = 0; index < 5; index += 1) {
      expect((await publicDb.rpc('submit_public_lead', { p_type: 'notify_me', p_name: 'Abebe', p_contact: '+251911000000', p_payload: { model: 'Pixel 10' } })).error).toBeNull()
    }
    expect((await publicDb.rpc('submit_public_lead', { p_type: 'notify_me', p_name: 'Abebe', p_contact: '+251911000000', p_payload: {} })).error?.message).toMatch(/Too many requests/)
  })
})

describe('editing a phone that is already on the shop', () => {
  it('lets a seller rename it and change its specifications and used-phone details, and records who did it', async () => {
    const { modelId, unitId } = await addPhone(seller, 'used', 'samsung-edit-me')
    const specs = { chipset: 'Y', batteryMah: 5100 }
    const renamed = await seller.from('phone_models').update({ name: 'Edited Phone', slug: 'samsung-edited-phone', specs, spec_meta: { batteryMah: { source: 'manual' } } }).eq('id', modelId)
    expect(renamed.error).toBeNull()
    const unit = await seller.from('used_units').update({ grade: 'B', ram_gb: 12, storage_gb: 512, color_name: 'White', battery_health_pct: 90 }).eq('id', unitId!)
    expect(unit.error).toBeNull()

    const { data: shown } = await publicDb.from('public_models').select('name,slug,specs').eq('id', modelId).maybeSingle()
    expect(shown).toMatchObject({ name: 'Edited Phone', slug: 'samsung-edited-phone', specs })
    const { data: shownUnit } = await publicDb.from('public_used_units').select('grade,ram_gb,storage_gb,color_name').eq('id', unitId!).maybeSingle()
    expect(shownUnit).toMatchObject({ grade: 'B', ram_gb: 12, storage_gb: 512, color_name: 'White' })

    const { rows } = await test.pg.query<{ table_name: string; user_id: string }>("select table_name, user_id from public.audit_log where action = 'UPDATE' and record_id in ($1, $2)", [modelId, unitId])
    expect(rows.map((row) => row.table_name).sort()).toEqual(['phone_models', 'used_units'])
    expect(new Set(rows.map((row) => row.user_id)).size).toBe(1)
    const { rows: who } = await test.pg.query<{ role: string }>('select role from public.profiles where id = $1', [rows[0]!.user_id])
    expect(who[0]?.role).toBe('staff')
  })
})

describe('restocking from a sale', () => {
  it('adds stock back to the same new-phone line and keeps the sale recorded', async () => {
    const { modelId } = await addPhone(seller, 'new', 'samsung-restock-new')
    const { data: variant } = await seller.from('variants').select('id,stock_count').eq('model_id', modelId).maybeSingle()
    const { data: saleId, error: sellError } = await seller.rpc('sell_variant', { p_variant_id: variant!.id, p_quantity: 2, p_sale_price: 50000, p_buyer_note: null })
    expect(sellError).toBeNull()

    const { error } = await seller.rpc('restock_from_sale', { p_sale_id: saleId, p_quantity: 4 })
    expect(error).toBeNull()
    const { data: after } = await seller.from('variants').select('stock_count,price').eq('id', variant!.id).maybeSingle()
    expect(after).toMatchObject({ stock_count: 3 - 2 + 4, price: 50000 })
    const { data: sale } = await seller.from('sales').select('undone_at').eq('id', saleId as string).maybeSingle()
    expect(sale).toMatchObject({ undone_at: null })
  })

  it('adds a new used phone copied from the sold one, without its IMEI, cost or notes', async () => {
    const { unitId } = await addPhone(owner, 'used', 'samsung-restock-used', { batteryHealthPct: 91, accessories: 'Box and charger', warrantyMonths: 3, costPrice: 20000, imei: '123456789012345', notesInternal: 'scratch on back' })
    const { data: saleId } = await owner.rpc('sell_used_unit', { p_unit_id: unitId, p_sale_price: 30000, p_buyer_note: null })

    const { data: newId, error } = await seller.rpc('restock_from_sale', { p_sale_id: saleId, p_quantity: 1 })
    expect(error).toBeNull()
    expect(newId).not.toBe(unitId)
    const { data: copy } = await owner.from('admin_used_units').select('*').eq('id', newId as string).maybeSingle()
    expect(copy).toMatchObject({ ram_gb: 8, storage_gb: 128, color_name: 'Blue', grade: 'A', battery_health_pct: 91, accessories: 'Box and charger', warranty_months: 3, price: 30000, status: 'available', is_published: true, cost_price: null, imei: null, notes_internal: '' })
    const { data: old } = await owner.from('used_units').select('status').eq('id', unitId!).maybeSingle()
    expect(old).toMatchObject({ status: 'sold' })

    const { error: tooMany } = await seller.rpc('restock_from_sale', { p_sale_id: saleId, p_quantity: 2 })
    expect(tooMany?.message).toMatch(/one at a time/)
  })

  it('refuses a restock from someone who is not signed in', async () => {
    const { error } = await publicDb.rpc('restock_from_sale', { p_sale_id: '33333333-3333-4333-8333-333333333333', p_quantity: 1 })
    expect(error).not.toBeNull()
  })
})

describe('the selling check script', () => {
  // Runs the script's steps as an owner inside a transaction that is cancelled, the way the script itself does.
  const runCheck = async (before = '') => {
    const ownerId = await test.addProfile('owner')
    let steps: { name: string; ok: boolean; problem?: string }[] = []
    await test.pg.transaction(async (tx) => {
      await tx.query("select set_config('app.user_id', $1, true), set_config('app.role', 'owner', true)", [ownerId])
      if (before) await tx.exec(before)
      steps = await checkSelling(async (text: string, params?: unknown[]) => (await tx.query(text, params)).rows)
      await tx.rollback()
    })
    return steps
  }

  it('passes every step on a healthy database and leaves nothing behind', async () => {
    const steps = await runCheck()
    expect(steps.map((step) => [step.name, step.ok])).toEqual([
      ['Add a new phone', true], ['Sell one of it', true], ['Undo that sale', true],
      ['Add a used phone', true], ['Reserve the used phone', true], ['Sell the used phone', true], ['Undo the used-phone sale', true],
    ])
    const { rows } = await test.pg.query<{ phones: number; sales: number }>("select (select count(*)::int from public.phone_models where slug like 'database-check-%') as phones, (select count(*)::int from public.sales where buyer_note = 'database check') as sales")
    expect(rows[0]).toEqual({ phones: 0, sales: 0 })
  })

  it('names the broken step and still checks the steps that do not depend on it', async () => {
    const steps = await runCheck('drop function public.sell_variant(uuid, integer, numeric, text)')
    expect(steps.filter((step) => !step.ok).map((step) => step.name)).toEqual(['Sell one of it', 'Undo that sale'])
    expect(steps.find((step) => step.name === 'Sell one of it')?.problem).toMatch(/sell_variant/)
    expect(steps.find((step) => step.name === 'Sell the used phone')?.ok).toBe(true)
  })
})

describe('ids', () => {
  it('are standard version-4 UUIDs, so the site’s input checks accept them', async () => {
    const { rows } = await test.pg.query<{ id: string }>('select public.new_uuid()::text as id from generate_series(1, 200)')
    for (const { id } of rows) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    expect(new Set(rows.map((row) => row.id)).size).toBe(200)
  })
})

describe('timestamps', () => {
  it('turns PostgreSQL time text into ISO strings, whatever the offset', async () => {
    const { isoTimestamp } = await import('../lib/db/pool')
    expect(isoTimestamp('2026-11-12 10:51:27.123456+00')).toBe('2026-11-12T10:51:27.123Z')
    expect(isoTimestamp('2026-11-12 13:51:27+03')).toBe('2026-11-12T10:51:27.000Z')
    expect(isoTimestamp('2026-11-12 16:21:27.5+05:30')).toBe('2026-11-12T10:51:27.500Z')
    expect(isoTimestamp('infinity')).toBe('infinity')
  })
})

describe('drafts', () => {
  it('saves a phone whose specs are not confirmed yet, keeps it hidden, and still refuses to publish it', async () => {
    const draft = await owner.rpc('create_inventory', {
      p_model: { brand: 'Honor', name: 'Draft phone', slug: 'honor-draft', status: 'available', specs: {}, specsReviewed: false, published: false },
      p_kind: 'new',
      p_variant: { ramGb: 8, storageGb: 256, colorName: 'Black', price: 40000, stockCount: 2 },
    })
    expect(draft.error).toBeNull()
    expect((await publicDb.from('public_models').select('id').eq('slug', 'honor-draft')).data).toEqual([])
    const published = await owner.rpc('create_inventory', {
      p_model: { brand: 'Honor', name: 'Draft phone 2', slug: 'honor-draft-2', status: 'available', specs: {}, specsReviewed: false, published: true },
      p_kind: 'new',
      p_variant: { ramGb: 8, storageGb: 256, colorName: 'Black', price: 40000, stockCount: 2 },
    })
    expect(published.error?.message).toMatch(/Confirm model specifications before publishing/)
  })
})

describe('product categories', () => {
  const saved = async (slug: string) => (await publicDb.from('public_models').select('category').eq('slug', slug).maybeSingle()).data?.category
  const add = (slug: string, category: string, size: { ramGb: number; storageGb: number }) => seller.rpc('create_inventory', {
    p_model: { brand: 'Anker', name: slug, slug, category, status: 'available', specs: {}, specsReviewed: true, published: true },
    p_kind: 'new', p_variant: { ...size, colorName: 'Unspecified', price: 5400, stockCount: 4 }, p_unit: null,
  })

  it('keeps a product without a category a phone, and refuses a category the shop does not have', async () => {
    await addPhone(seller, 'new', 'plain-phone')
    expect(await saved('plain-phone')).toBe('phones')
    expect((await add('mystery', 'furniture', { ramGb: 0, storageGb: 0 })).error?.message).toMatch(/category/)
  })

  it('shows a product under the category staff chose, moves it, and allows one without RAM or storage', async () => {
    expect((await add('power-bank', 'phone-accessories', { ramGb: 0, storageGb: 0 })).error).toBeNull()
    expect((await add('big-laptop', 'laptops', { ramGb: 64, storageGb: 4096 })).error).toBeNull()
    const { buildCatalog } = await import('../lib/db/catalog-rows')
    const load = async () => buildCatalog({
      models: (await publicDb.from('public_models').select('*').eq('status', 'available')).data as never, variants: (await publicDb.from('public_variants').select('*')).data as never,
      photos: [], units: [],
    }, (path) => path)
    const { filledCategories } = await import('../lib/categories')
    const catalog = await load()
    expect(filledCategories(catalog).map((item) => item.key)).toEqual(['phones', 'laptops', 'phone-accessories'])
    expect(catalog.find((item) => item.slug === 'power-bank')).toMatchObject({ category: 'phone-accessories', ram: 0, warrantyMonths: 0, tradeInEligible: false, simpleSpecs: { storage: '', ram: '' } })
    expect(catalog.find((item) => item.slug === 'big-laptop')?.simpleSpecs).toMatchObject({ storage: '4 TB', ram: '64 GB' })

    expect((await seller.from('phone_models').update({ category: 'computer-accessories' }).eq('slug', 'power-bank')).error).toBeNull()
    expect(filledCategories(await load()).map((item) => item.key)).toEqual(['phones', 'laptops', 'computer-accessories'])
  })
})
