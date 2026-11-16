import { apiRequest } from '../api/client'

/** Everything Rent Right holds about the signed-in user, from every service. */
export type DataExport = Record<string, unknown> & {
  exportedAt: string
  account: Record<string, unknown>
}

export type DeletionRequested = { sentTo: string; expiresInMinutes: number }

export function exportMyData() {
  return apiRequest<DataExport>('/users/me/export')
}

/** Emails a single-use confirmation link; nothing is deleted yet. */
export function requestAccountDeletion() {
  return apiRequest<DeletionRequested>('/users/me/deletion-request', { method: 'POST' })
}

/** The link from the email. Works signed out: the token is the proof. */
export function confirmAccountDeletion(token: string) {
  return apiRequest<{ deleted: boolean }>('/auth/account-deletion/confirm', {
    method: 'POST',
    body: { token },
    redirectOnUnauthorized: false,
    refreshOnUnauthorized: false,
  })
}

function saveFile(name: string, type: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  // Give the browser a moment to start the download before revoking.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function fileDate(data: DataExport) {
  return String(data.exportedAt ?? new Date().toISOString()).slice(0, 10)
}

/** Machine-readable copy (portability): pretty-printed JSON. */
export function downloadJson(data: DataExport) {
  saveFile(`rentright-data-${fileDate(data)}.json`, 'application/json', JSON.stringify(data, null, 2))
}

const escapeHtml = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const humanise = (key: string) => key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())

function cell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '<span class="none">—</span>'
  if (Array.isArray(value)) return value.length ? escapeHtml(value.map((v) => (typeof v === 'object' ? JSON.stringify(v) : v)).join(', ')) : '<span class="none">—</span>'
  if (typeof value === 'object') return escapeHtml(JSON.stringify(value))
  return escapeHtml(value)
}

function table(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return '<p class="none">Nothing here.</p>'
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))))
  return `<div class="wrap"><table><thead><tr>${columns.map((c) => `<th>${escapeHtml(humanise(c))}</th>`).join('')}</tr></thead><tbody>${rows
    .map((row) => `<tr>${columns.map((c) => `<td>${cell(row[c])}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`
}

/** Human-readable copy: a self-contained page that opens in any browser. */
export function downloadReadable(data: DataExport, title: string) {
  const sections = Object.entries(data)
    .filter(([key]) => !['about', 'exportedAt', 'account'].includes(key))
    .map(([key, value]) => {
      const rows = Array.isArray(value) ? (value as Record<string, unknown>[]) : []
      return `<section><h2>${escapeHtml(humanise(key))} <small>${rows.length}</small></h2>${table(rows)}</section>`
    })
    .join('')
  const account = Object.entries(data.account)
    .map(([key, value]) => `<dt>${escapeHtml(humanise(key))}</dt><dd>${cell(value)}</dd>`)
    .join('')
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><style>
body{font:15px/1.5 system-ui,sans-serif;margin:0 auto;max-width:1100px;padding:32px 16px;color:#16181d;background:#fff}
h1{margin:0 0 4px}h2{margin:32px 0 10px;font-size:18px}h2 small{color:#777;font-weight:400}
.about{color:#555;max-width:70ch}dl{display:grid;grid-template-columns:max-content 1fr;gap:6px 18px}dt{color:#666}dd{margin:0}
.wrap{overflow-x:auto;border:1px solid #ddd;border-radius:8px}table{border-collapse:collapse;width:100%;font-size:13px}
th,td{text-align:left;padding:7px 10px;border-bottom:1px solid #eee;vertical-align:top}th{background:#f6f6f7;white-space:nowrap}.none{color:#999}
</style></head><body><h1>${escapeHtml(title)}</h1><p class="about">${escapeHtml(data.about)}</p>
<p class="about">Exported ${escapeHtml(new Date(data.exportedAt).toLocaleString())}</p><h2>Account</h2><dl>${account}</dl>${sections}</body></html>`
  saveFile(`rentright-data-${fileDate(data)}.html`, 'text/html', html)
}

/** How many records of each kind an export holds, for the on-screen summary. */
export function summarise(data: DataExport) {
  return Object.entries(data)
    .filter(([, value]) => Array.isArray(value))
    .map(([key, value]) => ({ key, count: (value as unknown[]).length }))
}
