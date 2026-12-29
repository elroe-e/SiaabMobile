import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Switch } from 'glisse'
import 'glisse/styles.css'
import '../index.css'
import '../shop/shop.css'
import './preview.css'
import App from '../App'
import Link from './link'
import { navigate, usePathname } from './navigation'
import { answer, shopData, shopProducts, showExamples, useRows } from './store'

const TestAdmin = lazy(() => import('./admin'))

/*
 * The test copy: the real shop pages on a static page of their own, with no server and no database.
 * Nothing a tester does here can reach the shop: requests are answered on the spot, and links that
 * would call, email or message the shop only say what they would have done.
 */
let announce: (text: string) => void = () => undefined

window.fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (url.startsWith('/api/auth/logout')) return Response.json({})
  if (url.startsWith('/api/admin/sales')) return Response.json({ error: 'Recording sales is not part of the test copy.' }, { status: 400 })
  const reply = answer(url, init?.method ?? 'GET', typeof init?.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {})
  if (reply) return Response.json(reply.body, { status: reply.status })
  if (!url.startsWith('/api/leads')) throw new Error('The test copy has no server.')
  announce('Test copy: your request was not sent to the shop.')
  return new Response('{"id":"test"}', { status: 200, headers: { 'content-type': 'application/json' } })
}
// The page that shows the test copy may block the browser's own question boxes, which would leave these buttons dead.
window.confirm = () => true
window.prompt = () => { announce('Test copy: sales and reservations are not recorded here.'); return null }
window.alert = (message) => announce(String(message))
document.addEventListener('click', (event) => {
  const link = (event.target as Element | null)?.closest?.('a')
  const href = link?.getAttribute('href') ?? ''
  const what = href.startsWith('tel:') ? 'call the shop' : href.startsWith('mailto:') ? 'email the shop' : /^https:\/\/wa\.me\//.test(href) ? 'open WhatsApp with this message ready to send' : ''
  if (!what) return
  event.preventDefault()
  event.stopPropagation()
  announce(`Test copy: on the real site this would ${what}.`)
}, true)

function TestCopy() {
  const [withExamples, setWithExamples] = useState(true)
  const [note, setNote] = useState('')
  useEffect(() => {
    let timer = 0
    announce = (text) => { setNote(text); window.clearTimeout(timer); timer = window.setTimeout(() => setNote(''), 4200) }
    return () => window.clearTimeout(timer)
  }, [])
  const rows = useRows()
  const products = useMemo(() => shopProducts(), [rows])
  const data = useMemo(() => shopData(), [rows])
  const path = usePathname()
  const admin = path.startsWith('/admin')
  useEffect(() => { if (path === '/admin/login') navigate('/', { replace: true }) }, [path])
  return <>
    <div className="test-bar"><span><b>Test copy.</b> <span className="test-more">{admin ? 'Changes here stay on this page and reset when you reload.' : 'The live shop is not touched.'}</span></span><Link href={admin ? '/' : '/admin/inventory'}>{admin ? 'See the shop' : 'Try the admin'}</Link><label>Examples<Switch aria-label="Example products" checked={withExamples} onCheckedChange={(on) => { setWithExamples(on); showExamples(on) }} /></label></div>
    {admin ? <Suspense fallback={null}><TestAdmin examples={withExamples} /></Suspense> : <App initialPhones={products} initialStoreData={data} />}
    {note && <div className="test-note" role="status">{note}</div>}
  </>
}

if (!document.documentElement.dataset.theme) document.documentElement.dataset.theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
// The artifact host may rebuild the <html> tag, so the attribute in index.html is not enough.
document.documentElement.dataset.glisseRefraction = 'off'
createRoot(document.getElementById('root')!).render(<TestCopy />)
