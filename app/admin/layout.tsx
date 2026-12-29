import type { Metadata } from 'next'
import { AdminPageMark } from './admin-page-mark'
import './admin.css'

export const metadata: Metadata = {
  title: { default: 'Admin | Siaab Tech', template: '%s | Siaab Tech Admin' },
  robots: { index: false, follow: false, nocache: true },
}

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className="admin-root"><AdminPageMark />{children}</div>
}
