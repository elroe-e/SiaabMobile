import 'server-only'
import { createDbClient } from './client'
import { photoUrl } from './photos'
import { phones as samplePhones } from '../../data/phones'
import { buildCatalog, type PublicModel, type PublicModelPhoto, type PublicUsedUnit, type PublicVariant } from './catalog-rows'
import { isDatabaseConfigured } from './pool'
import type { Phone } from '../../types'

export async function getPublicCatalog(): Promise<Phone[]> {
  if (!isDatabaseConfigured) return samplePhones
  const db = createDbClient()
  const [modelsResult, variantsResult, photosResult, unitsResult] = await Promise.all([
    db.from('public_models').select('*').eq('status', 'available'),
    db.from('public_variants').select('*'),
    db.from('public_model_photos').select('*'),
    db.from('public_used_units').select('*'),
  ])
  const errors = [modelsResult.error, variantsResult.error, photosResult.error, unitsResult.error].filter(Boolean)
  if (errors.length) throw new Error(`Could not load the shop catalog: ${errors.map((error) => error?.message).join('; ')}`)
  return buildCatalog({
    models: (modelsResult.data ?? []) as PublicModel[],
    variants: (variantsResult.data ?? []) as PublicVariant[],
    photos: (photosResult.data ?? []) as PublicModelPhoto[],
    units: (unitsResult.data ?? []) as PublicUsedUnit[],
  }, photoUrl)
}
