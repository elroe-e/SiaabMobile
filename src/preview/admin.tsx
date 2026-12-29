import { usePathname } from './navigation'
import { AdminPageMark } from '../../app/admin/admin-page-mark'
import { AdminShell } from '../../app/admin/admin-shell'
import { InventoryManager } from '../../app/admin/inventory/ui'
import '../../app/admin/admin.css'

/** The real Inventory screen on the test copy's sample products. */
export default function TestAdmin({ examples }: { examples: boolean }) {
  const path = usePathname()
  return <div className="admin-root"><AdminPageMark /><AdminShell name="Test" role="owner">
    {path === '/admin/inventory' ? <InventoryManager key={String(examples)} role="owner" /> : <section className="admin-card"><h2>Not in the test copy</h2><p>Only Inventory can be tried here. The other screens work as they do on the live site.</p></section>}
  </AdminShell></div>
}
