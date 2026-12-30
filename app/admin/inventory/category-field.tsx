import { categories, memoryLimits, needsMemory } from '../../../src/lib/categories'
import type { Category } from '../../../src/types'

/** "8GB / 256GB", or only the part a product has. */
export const memoryText = (ramGb: number, storageGb: number) => [ramGb ? `${ramGb}GB` : '', storageGb ? `${storageGb}GB` : ''].filter(Boolean).join(' / ')
export const configurationText = (row: { ram_gb: number; storage_gb: number; color_name: string }) => [memoryText(row.ram_gb, row.storage_gb), /^unspecified$/i.test(row.color_name) ? '' : row.color_name].filter(Boolean).join(' · ')

export function CategoryField({ value, onChange, note }: { value: Category; onChange: (category: Category) => void; note: string }) {
  return <label className="admin-label full">Category<select value={value} onChange={(event) => onChange(event.target.value as Category)}>{categories.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select><small className="admin-inline-note">{note}</small></label>
}

/** RAM and storage. Wearables, games and accessories may leave them empty. */
export function MemoryFields({ category, ramGb, storageGb, onRam, onStorage }: { category: Category; ramGb: string; storageGb: string; onRam: (value: string) => void; onStorage: (value: string) => void }) {
  const required = needsMemory(category)
  const limits = memoryLimits(category)
  const hint = required ? '' : 'Leave empty if it has none. '
  return <>
    <label className="admin-label">RAM (GB)<input type="number" min={required ? 1 : 0} max={limits.ram} required={required} value={ramGb} onChange={(event) => onRam(event.target.value)} />{hint && <small className="admin-inline-note">{hint}</small>}</label>
    <label className="admin-label">Storage (GB)<input type="number" min={required ? 1 : 0} max={limits.storage} required={required} value={storageGb} onChange={(event) => onStorage(event.target.value)} /><small className="admin-inline-note">{hint}For 1 TB, enter 1024.</small></label>
  </>
}
