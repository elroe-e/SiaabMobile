import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAdmin } from '../../../../src/lib/auth/session'
import { colorHex, splitColors } from '../../../../src/lib/colors'
import { categories, categoryKeys, needsMemory } from '../../../../src/lib/categories'
import { modelSlug } from '../../../../src/lib/format'
import type { Category } from '../../../../src/types'

const commonSchema = z.object({
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(120),
  slug: z.string().trim().min(1).max(160).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  category: z.enum(categoryKeys).default('phones'),
  tagline: z.string().trim().max(240).default(''),
  status: z.enum(['available', 'upcoming', 'discontinued']).default('available'),
  expectedDate: z.string().max(80).optional(),
  expectedPriceRange: z.string().max(80).optional(),
  specs: z.record(z.string(), z.unknown()).default({}),
  specMeta: z.record(z.string(), z.unknown()).default({}),
  specsReviewed: z.boolean().default(false),
  isPublished: z.boolean().default(false),
})

const variantSchema = z.object({
  ramGb: z.number().int().min(0).max(256),
  storageGb: z.number().int().min(0).max(16384),
  colorName: z.string().trim().min(1).max(50),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#777777'),
  price: z.number().positive(),
  oldPrice: z.preprocess((value) => value === '' || value === null ? undefined : value, z.number().positive().optional()),
  costPrice: z.number().nonnegative().optional(),
  stockCount: z.number().int().min(0),
  lowStockThreshold: z.number().int().min(0).default(2),
})

const unitSchema = z.object({
  ramGb: z.number().int().min(0).max(256),
  storageGb: z.number().int().min(0).max(16384),
  colorName: z.string().trim().min(1).max(50),
  grade: z.enum(['A', 'B', 'C']),
  batteryHealthPct: z.number().int().min(1).max(100).optional(),
  accessories: z.string().trim().max(200).default('Phone only'),
  warrantyMonths: z.number().int().min(0).max(120).default(0),
  price: z.number().positive(),
  costPrice: z.number().nonnegative().optional(),
  imei: z.string().regex(/^\d{14,16}$/).optional().or(z.literal('')),
  notesInternal: z.string().max(2000).default(''),
})

const requestSchema = commonSchema.extend({
  kind: z.enum(['new', 'used', 'upcoming']),
  variant: variantSchema.optional(),
  unit: unitSchema.optional(),
}).strict()

const memoryNeeded = 'Enter the RAM and storage. Only wearables, games and accessories can go without.'
const lacksMemory = (category: Category, size: { ramGb?: number | undefined; storageGb?: number | undefined }) => needsMemory(category) && (size.ramGb === 0 || size.storageGb === 0)

export async function GET(request: Request) {
  try {
    const { db, profile } = await requireAdmin()
    const url = new URL(request.url)
    const type = url.searchParams.get('type') ?? 'all'
    const owner = profile.role === 'owner'
    const [models, variants, used, ownerUnits, variantCosts] = await Promise.all([
      db.from('phone_models').select('id,brand_id,name,slug,category,status,expected_date,expected_price_range,tagline,specs,spec_meta,specs_reviewed,created_at,brands(name)').order('updated_at', { ascending: false }),
      type === 'used' ? Promise.resolve({ data: [], error: null }) : db.from('variants').select('id,model_id,ram_gb,storage_gb,color_name,color_hex,price,old_price,stock_count,low_stock_threshold,is_published,created_at,phone_models(name,slug,category,specs_reviewed,brands(name))').is('hidden_at', null).order('created_at', { ascending: false }),
      type === 'new' ? Promise.resolve({ data: [], error: null }) : db.from('used_units').select('id,model_id,ram_gb,storage_gb,color_name,grade,battery_health_pct,accessories,warranty_months,price,status,is_published,reserved_until,sold_at,created_at,phone_models(name,slug,category,specs_reviewed,brands(name))').is('hidden_at', null).order('created_at', { ascending: false }),
      type === 'new' || !owner ? Promise.resolve({ data: [], error: null }) : db.from('admin_used_units').select('id,cost_price,imei,notes_internal'),
      type === 'used' || !owner ? Promise.resolve({ data: [], error: null }) : db.from('admin_variant_costs').select('id,cost_price'),
    ])
    const error = models.error ?? variants.error ?? used.error ?? ownerUnits.error ?? variantCosts.error
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    const privateFields = new Map((ownerUnits.data ?? []).map((unit) => [unit.id, unit]))
    const usedRows = (used.data ?? []).map((unit) => ({ ...unit, ...(privateFields.get(unit.id) ?? {}) }))
    // Sellers never receive the bought-for price; the owner gets it from a view that hides it from everyone else.
    const costs = new Map((variantCosts.data ?? []).map((row) => [row.id, row.cost_price]))
    const variantRows = (variants.data ?? []).map((row) => owner ? { ...row, cost_price: costs.get(row.id) ?? null } : row)
    return NextResponse.json({ models: models.data ?? [], variants: variantRows, used: usedRows }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not load inventory.'
    return NextResponse.json({ error: message }, { status: message.includes('Authentication') || message.includes('permission') ? 403 : 500 })
  }
}

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid inventory details.' }, { status: 400 })
  const input = parsed.data
  if (input.kind === 'new' && !input.variant) return NextResponse.json({ error: 'Enter a new-phone variant.' }, { status: 400 })
  if (input.kind === 'used' && !input.unit) return NextResponse.json({ error: 'Enter used-unit details.' }, { status: 400 })
  if (input.status === 'upcoming' && !input.expectedDate) return NextResponse.json({ error: 'Add an expected date for an upcoming model.' }, { status: 400 })
  const memory = input.kind === 'new' ? input.variant : input.kind === 'used' ? input.unit : undefined
  if (memory && lacksMemory(input.category, memory)) return NextResponse.json({ error: memoryNeeded }, { status: 400 })
  const colors = input.kind === 'new' && input.variant ? splitColors(input.variant.colorName) : []
  if (input.kind === 'new' && colors.length === 0) return NextResponse.json({ error: 'Enter at least one colour.' }, { status: 400 })
  try {
    const { db, profile } = await requireAdmin()
    if (input.kind === 'used' && profile.role !== 'owner' && (input.unit?.costPrice !== undefined || input.unit?.imei || input.unit?.notesInternal)) {
      return NextResponse.json({ error: 'Only the owner can set cost price, IMEI or internal notes.' }, { status: 403 })
    }
    if (input.kind === 'new' && profile.role !== 'owner' && input.variant?.costPrice !== undefined) {
      return NextResponse.json({ error: 'Only the owner can set the bought-for price.' }, { status: 403 })
    }
    // "xiaomi" and "Xiaomi" are the same brand: reuse the saved spelling instead of failing on a second brand with the same address.
    const { data: knownBrand, error: brandError } = await db.from('brands').select('name').ilike('name', input.brand.replace(/[\\%_]/g, '\\$&')).limit(1).maybeSingle()
    if (brandError) return NextResponse.json({ error: brandError.message }, { status: 500 })
    if (knownBrand?.name) input.brand = knownBrand.name
    const variantRows = (modelId: string, names: string[], published: boolean) => names.map((name) => ({
      model_id: modelId, ram_gb: input.variant!.ramGb, storage_gb: input.variant!.storageGb, color_name: name, color_hex: colorHex(name),
      price: input.variant!.price, old_price: input.variant!.oldPrice ?? null, stock_count: input.variant!.stockCount,
      ...(input.variant!.costPrice !== undefined ? { cost_price: input.variant!.costPrice } : {}),
      low_stock_threshold: input.variant!.lowStockThreshold, is_published: published,
    }))

    // Adding another colour or storage to a phone that already exists only needs new variants.
    if (input.kind === 'new') {
      const { data: existing, error: lookupError } = await db.from('phone_models').select('id,category,specs_reviewed').eq('slug', input.slug).maybeSingle()
      if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 })
      if (existing) {
        const saved = categories.find((item) => item.key === existing.category)
        if (saved && saved.key !== input.category) {
          const [listedVariants, listedUnits] = await Promise.all((['variants', 'used_units'] as const).map((table) => db.from(table).select('id').eq('model_id', existing.id).is('hidden_at', null)))
          const listError = listedVariants?.error ?? listedUnits?.error
          if (listError) return NextResponse.json({ error: listError.message }, { status: 500 })
          if (listedVariants?.data?.length || listedUnits?.data?.length) return NextResponse.json({ error: `This product is already saved under ${saved.label}. Choose ${saved.label} here, or change its category with Edit.` }, { status: 400 })
          // Nothing of it is left in the inventory list to edit, so the category chosen now counts.
          const { error: moveError } = await db.from('phone_models').update({ category: input.category }).eq('id', existing.id)
          if (moveError) return NextResponse.json({ error: moveError.message }, { status: 400 })
        }
        if (input.isPublished && !existing.specs_reviewed) return NextResponse.json({ error: 'Confirm model specifications before publishing.' }, { status: 400 })
        // A colour/RAM/storage that was hidden after being sold comes back with the new price and quantity instead of failing as a duplicate.
        const { data: same, error: sameError } = await db.from('variants').select('id,color_name,hidden_at').eq('model_id', existing.id).eq('ram_gb', input.variant!.ramGb).eq('storage_gb', input.variant!.storageGb)
        if (sameError) return NextResponse.json({ error: sameError.message }, { status: 500 })
        const hidden = new Map((same ?? []).filter((row) => row.hidden_at).map((row) => [String(row.color_name).toLowerCase(), row.id as string]))
        for (const row of variantRows(existing.id, colors.filter((name) => hidden.has(name.toLowerCase())), input.isPublished)) {
          const { error: showError } = await db.from('variants').update({ ...row, hidden_at: null }).eq('id', hidden.get(row.color_name.toLowerCase()))
          if (showError) return NextResponse.json({ error: showError.message }, { status: 400 })
        }
        const fresh = colors.filter((name) => !hidden.has(name.toLowerCase()))
        const { error: insertError } = fresh.length ? await db.from('variants').insert(variantRows(existing.id, fresh, input.isPublished)) : { error: null }
        if (insertError) return NextResponse.json({ error: insertError.message.includes('duplicate') ? 'That colour, RAM and storage combination already exists for this phone.' : insertError.message }, { status: 400 })
        return NextResponse.json({ modelId: existing.id, existingModel: true }, { status: 201 })
      }
    }
    if (input.isPublished && !input.specsReviewed) return NextResponse.json({ error: 'Confirm model specifications before publishing.' }, { status: 400 })

    const { data: id, error } = await db.rpc('create_inventory', {
      p_model: {
        brand: input.brand, name: input.model, slug: input.slug, category: input.category, tagline: '',
        status: input.status, expectedDate: input.expectedDate ?? null, expectedPriceRange: input.expectedPriceRange ?? null,
        specs: input.specs, specMeta: input.specMeta, specsReviewed: input.specsReviewed,
        published: input.isPublished,
      },
      p_kind: input.kind,
      p_variant: input.variant ? {
        ...input.variant, colorName: colors[0] ?? input.variant.colorName, colorHex: colorHex(colors[0] ?? input.variant.colorName), oldPrice: input.variant.oldPrice ?? null,
      } : null,
      p_unit: input.unit ? {
        ...input.unit, batteryHealthPct: input.unit.batteryHealthPct ?? null,
        costPrice: input.unit.costPrice ?? null, imei: input.unit.imei ?? null,
      } : null,
    })
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    const created = (typeof id === 'object' && id !== null ? id : { modelId: id }) as { modelId?: string }
    if (input.kind === 'new' && colors.length > 1 && created.modelId) {
      const { error: extraError } = await db.from('variants').insert(variantRows(created.modelId, colors.slice(1), input.isPublished))
      if (extraError) return NextResponse.json({ error: `The phone was created, but the extra colours could not be added: ${extraError.message}` }, { status: 500 })
    }
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save inventory.'
    return NextResponse.json({ error: message }, { status: message.includes('Authentication') || message.includes('permission') ? 403 : 500 })
  }
}

const updateSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('variant'), id: z.string().uuid(), ramGb: z.number().int().min(0).max(256).optional(), storageGb: z.number().int().min(0).max(16384).optional(), colorName: z.string().trim().min(1).max(50).optional(), confirmSpecs: z.boolean().optional(), stockCount: z.number().int().min(0).optional(), price: z.number().positive().optional(), lowStockThreshold: z.number().int().min(0).optional(), isPublished: z.boolean().optional(), costPrice: z.number().nonnegative().nullable().optional() }).strict(),
  z.object({ type: z.literal('unit'), id: z.string().uuid(), ramGb: z.number().int().min(0).max(256).optional(), storageGb: z.number().int().min(0).max(16384).optional(), colorName: z.string().trim().min(1).max(50).optional(), grade: z.enum(['A', 'B', 'C']).optional(), batteryHealthPct: z.number().int().min(1).max(100).nullable().optional(), confirmSpecs: z.boolean().optional(), price: z.number().positive().optional(), isPublished: z.boolean().optional(), accessories: z.string().max(200).optional(), warrantyMonths: z.number().int().min(0).max(120).optional(), costPrice: z.number().nonnegative().nullable().optional(), imei: z.string().regex(/^\d{14,16}$/).nullable().optional(), notesInternal: z.string().max(2000).optional() }).strict(),
  z.object({ type: z.literal('model'), id: z.string().uuid(), name: z.string().trim().min(1).max(120).optional(), category: z.enum(categoryKeys).optional(), tagline: z.string().max(240).optional(), expectedDate: z.string().max(80).optional(), expectedPriceRange: z.string().max(80).optional(), specs: z.record(z.string(), z.unknown()).optional(), specMeta: z.record(z.string(), z.unknown()).optional(), specsReviewed: z.boolean().optional() }).strict(),
])

const deleteSchema = z.object({ type: z.enum(['model', 'variant', 'unit']), id: z.string().uuid() }).strict()

type AdminClient = Awaited<ReturnType<typeof requireAdmin>>['db']

/** Marks the phone model behind a variant or used unit as having reviewed specifications. Returns an error message or null. */
async function confirmModelSpecs(db: AdminClient, table: 'variants' | 'used_units', id: string): Promise<string | null> {
  const { data: row, error: lookupError } = await db.from(table).select('model_id').eq('id', id).maybeSingle()
  if (lookupError || !row) return lookupError?.message ?? 'That item no longer exists.'
  const { error } = await db.from('phone_models').update({ specs_reviewed: true }).eq('id', row.model_id)
  return error?.message ?? null
}

export async function PATCH(request: Request) {
  const parsed = updateSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Invalid inventory update.' }, { status: 400 })
  try {
    const { db, profile } = await requireAdmin()
    const input = parsed.data
    if (input.type === 'unit' && profile.role !== 'owner' && (input.costPrice !== undefined || input.imei !== undefined || input.notesInternal !== undefined)) {
      return NextResponse.json({ error: 'Only the owner can change private used-phone fields.' }, { status: 403 })
    }
    if (input.type === 'variant' && profile.role !== 'owner' && input.costPrice !== undefined) {
      return NextResponse.json({ error: 'Only the owner can change the bought-for price.' }, { status: 403 })
    }
    if (input.type !== 'model' && (input.ramGb === 0 || input.storageGb === 0)) {
      const { data: row, error: rowError } = await db.from(input.type === 'variant' ? 'variants' : 'used_units').select('phone_models(category)').eq('id', input.id).maybeSingle()
      if (rowError) return NextResponse.json({ error: rowError.message }, { status: 500 })
      const model = Array.isArray(row?.phone_models) ? row.phone_models[0] : row?.phone_models
      if (lacksMemory((model?.category ?? 'phones') as Category, input)) return NextResponse.json({ error: memoryNeeded }, { status: 400 })
    }
    let error: { message: string } | null
    if (input.type === 'variant') {
      const values = { ...(input.stockCount !== undefined ? { stock_count: input.stockCount } : {}), ...(input.price !== undefined ? { price: input.price } : {}), ...(input.lowStockThreshold !== undefined ? { low_stock_threshold: input.lowStockThreshold } : {}), ...(input.isPublished !== undefined ? { is_published: input.isPublished } : {}), ...(input.colorName !== undefined ? { color_name: input.colorName, color_hex: colorHex(input.colorName) } : {}), ...(input.ramGb !== undefined ? { ram_gb: input.ramGb } : {}), ...(input.storageGb !== undefined ? { storage_gb: input.storageGb } : {}), ...(input.costPrice !== undefined ? { cost_price: input.costPrice } : {}) }
      if (!Object.keys(values).length && !input.confirmSpecs) return NextResponse.json({ error: 'No changes provided.' }, { status: 400 })
      if (input.confirmSpecs) {
        const confirmed = await confirmModelSpecs(db, 'variants', input.id)
        if (confirmed) return NextResponse.json({ error: confirmed }, { status: 400 })
      }
      if (Object.keys(values).length) ({ error } = await db.from('variants').update(values).eq('id', input.id))
      else error = null
      if (error?.message.includes('duplicate')) error = { message: 'Another variant of this phone already has that colour, RAM and storage.' }
    } else if (input.type === 'unit') {
      const values = { ...(input.price !== undefined ? { price: input.price } : {}), ...(input.isPublished !== undefined ? { is_published: input.isPublished } : {}), ...(input.accessories !== undefined ? { accessories: input.accessories } : {}), ...(input.warrantyMonths !== undefined ? { warranty_months: input.warrantyMonths } : {}), ...(input.costPrice !== undefined ? { cost_price: input.costPrice } : {}), ...(input.imei !== undefined ? { imei: input.imei } : {}), ...(input.notesInternal !== undefined ? { notes_internal: input.notesInternal } : {}), ...(input.ramGb !== undefined ? { ram_gb: input.ramGb } : {}), ...(input.storageGb !== undefined ? { storage_gb: input.storageGb } : {}), ...(input.colorName !== undefined ? { color_name: input.colorName } : {}), ...(input.grade !== undefined ? { grade: input.grade } : {}), ...(input.batteryHealthPct !== undefined ? { battery_health_pct: input.batteryHealthPct } : {}) }
      if (!Object.keys(values).length && !input.confirmSpecs) return NextResponse.json({ error: 'No changes provided.' }, { status: 400 })
      if (input.confirmSpecs) {
        const confirmed = await confirmModelSpecs(db, 'used_units', input.id)
        if (confirmed) return NextResponse.json({ error: confirmed }, { status: 400 })
      }
      if (Object.keys(values).length) ({ error } = await db.from('used_units').update(values).eq('id', input.id))
      else error = null
    } else {
      const values = { ...(input.category !== undefined ? { category: input.category } : {}), ...(input.tagline !== undefined ? { tagline: input.tagline } : {}), ...(input.expectedDate !== undefined ? { expected_date: input.expectedDate } : {}), ...(input.expectedPriceRange !== undefined ? { expected_price_range: input.expectedPriceRange } : {}), ...(input.specs !== undefined ? { specs: input.specs } : {}), ...(input.specMeta !== undefined ? { spec_meta: input.specMeta } : {}), ...(input.specsReviewed !== undefined ? { specs_reviewed: input.specsReviewed } : {}) }
      // The shop hides every colour and storage of a phone whose specifications are not confirmed, so a confirmation is never taken back here.
      if (input.specsReviewed === false) {
        const { data: current, error: lookupError } = await db.from('phone_models').select('specs_reviewed').eq('id', input.id).maybeSingle()
        if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 500 })
        if (current?.specs_reviewed) return NextResponse.json({ error: 'These specifications are already confirmed. To take the phone off the shop, untick Publish instead.' }, { status: 400 })
      }
      let renamed: { name: string; slug: string } | Record<string, never> = {}
      if (input.name !== undefined) {
        if (!/[a-z0-9]/i.test(input.name)) return NextResponse.json({ error: 'Use English letters or numbers in the model name; it also makes the phone page address.' }, { status: 400 })
        // Renaming also moves the phone page address, so a later "Add phone" with the new name finds this model.
        const { data: current, error: lookupError } = await db.from('phone_models').select('name,brands(name)').eq('id', input.id).maybeSingle()
        if (lookupError || !current) return NextResponse.json({ error: lookupError?.message ?? 'That phone no longer exists.' }, { status: 400 })
        const brand = Array.isArray(current.brands) ? current.brands[0]?.name : current.brands?.name
        if (input.name !== current.name) renamed = { name: input.name, slug: modelSlug(brand ?? '', input.name) }
      }
      const allValues = { ...values, ...renamed }
      // A name that is already saved is not an error: it happens when a save is retried after the stock line failed.
      if (!Object.keys(allValues).length) return input.name !== undefined ? NextResponse.json({ ok: true }) : NextResponse.json({ error: 'No changes provided.' }, { status: 400 })
      ;({ error } = await db.from('phone_models').update(allValues).eq('id', input.id))
      if (error?.message.includes('duplicate')) error = { message: 'Another phone already has that name.' }
    }
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    // A cost entered after the phone was already sold fills in those sales; sales that already have a cost keep it.
    if (input.type !== 'model' && input.costPrice != null) {
      const { error: fillError } = await db.from('sales').update({ unit_cost: input.costPrice }).eq(input.type === 'variant' ? 'variant_id' : 'unit_id', input.id).is('unit_cost', null)
      if (fillError) return NextResponse.json({ error: `The phone was saved, but its earlier sales could not take the cost: ${fillError.message}` }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not update inventory.'
    return NextResponse.json({ error: message }, { status: message.includes('Authentication') || message.includes('permission') ? 403 : 500 })
  }
}

export async function DELETE(request: Request) {
  const parsed = deleteSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: 'Invalid deletion request.' }, { status: 400 })
  try {
    const { db, profile } = await requireAdmin('owner')
    const { type, id } = parsed.data
    if (type === 'model') {
      const [variants, units, hiddenVariants, hiddenUnits] = await Promise.all([
        db.from('variants').select('id', { count: 'exact', head: true }).eq('model_id', id).is('hidden_at', null),
        db.from('used_units').select('id', { count: 'exact', head: true }).eq('model_id', id).is('hidden_at', null),
        db.from('variants').select('id', { count: 'exact', head: true }).eq('model_id', id).not('hidden_at', 'is', null),
        db.from('used_units').select('id', { count: 'exact', head: true }).eq('model_id', id).not('hidden_at', 'is', null),
      ])
      const countError = variants.error ?? units.error ?? hiddenVariants.error ?? hiddenUnits.error
      if (countError) return NextResponse.json({ error: countError.message }, { status: 500 })
      if ((variants.count ?? 0) > 0 || (units.count ?? 0) > 0) return NextResponse.json({ error: 'This model has stock records; delete those records first.' }, { status: 409 })
      if ((hiddenVariants.count ?? 0) > 0 || (hiddenUnits.count ?? 0) > 0) return NextResponse.json({ error: 'This model has sales history, so it stays saved for your sales records.' }, { status: 409 })
    } else {
      // A phone that has been sold is hidden instead of deleted, so Sales history keeps its name and totals.
      const sold = await db.from('sales').select('id', { count: 'exact', head: true }).eq(type === 'variant' ? 'variant_id' : 'unit_id', id)
      if (sold.error) return NextResponse.json({ error: sold.error.message }, { status: 500 })
      if ((sold.count ?? 0) > 0) {
        const { error } = await db.from(type === 'variant' ? 'variants' : 'used_units').update({ hidden_at: new Date().toISOString() }).eq('id', id)
        if (error) return NextResponse.json({ error: error.message }, { status: 400 })
        return NextResponse.json({ ok: true, hidden: true, actor: profile.id })
      }
    }
    const table = type === 'model' ? 'phone_models' : type === 'variant' ? 'variants' : 'used_units'
    const { error } = await db.from(table).delete().eq('id', id)
    if (error) return NextResponse.json({ error: error.message }, { status: 400 })
    return NextResponse.json({ ok: true, actor: profile.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not delete inventory.'
    return NextResponse.json({ error: message }, { status: message.includes('Authentication') || message.includes('permission') ? 403 : 500 })
  }
}
