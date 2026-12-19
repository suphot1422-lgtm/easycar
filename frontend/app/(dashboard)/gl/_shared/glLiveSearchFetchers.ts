import { as400SortCompare } from '@/lib/utils'
import type { AS400LiveSearchOption } from '@/components/ui/as400-live-search-input'
import type { GlAccountLookupItem, GlPrefixLookupItem } from './GlLookupModals'
import type { SimpleLookupItem } from './GlLinkingLookups'
import { formatGlAccountCode, formatGlPrefix, GL_API_BASE } from './glUtils'

export interface GlAssetSubtypeLookupItem {
  code: string
  thai_name: string
  next_serial: number
}

export interface GlUndisposedAssetLookupItem {
  branch_code: string
  dept_code: string
  asset_group: string
  asset_type: string
  asset_serial: number
  barcode: string
  account_code: string
  account_name: string
  vendor_code: string
  tax_invoice_no: string
  tax_invoice_date_formatted: string
  start_date_formatted: string
  cost_amount: number
  depreciated_amt: number
  net_value: number
  desc1: string
  desc2: string
}

const DEFAULT_MAX = 20

export async function fetchGlAccountLiveOptions(
  companyCode: string,
  query: string,
  detailOnly = true,
  maxResults = DEFAULT_MAX,
): Promise<AS400LiveSearchOption<GlAccountLookupItem>[]> {
  const qs = new URLSearchParams({
    company_code: companyCode || '99',
    detail_only: detailOnly ? 'true' : 'false',
  })
  if (query.trim()) qs.set('search', query.trim())
  const res = await fetch(`${GL_API_BASE}/lookups/accounts?${qs.toString()}`)
  if (!res.ok) return []
  const json = await res.json()
  const rows: GlAccountLookupItem[] = Array.isArray(json?.items) ? json.items : []
  return rows
    .sort((a, b) => as400SortCompare(a.account_code, b.account_code))
    .slice(0, maxResults)
    .map((r, i) => {
      const displayCode = r.full_account_code || formatGlAccountCode(r.account_code)
      return {
        key: `${r.account_code}-${i}`,
        code: displayCode,
        label: r.thai_name || r.display_name || '-',
        sublabel: r.eng_name || undefined,
        raw: r,
      }
    })
}

export async function fetchGlPrefixLiveOptions(
  companyCode: string,
  query: string,
  maxResults = DEFAULT_MAX,
): Promise<AS400LiveSearchOption<GlPrefixLookupItem>[]> {
  const qs = new URLSearchParams({ company_code: companyCode || '99' })
  if (query.trim()) qs.set('search', query.trim())
  const res = await fetch(`${GL_API_BASE}/lookups/prefixes?${qs.toString()}`)
  if (!res.ok) return []
  const json = await res.json()
  const rows: GlPrefixLookupItem[] = Array.isArray(json?.items) ? json.items : []
  return rows
    .sort((a, b) => as400SortCompare(a.prefix_code, b.prefix_code))
    .slice(0, maxResults)
    .map((r, i) => ({
      key: `${r.prefix_code}-${i}`,
      code: formatGlPrefix(r.prefix_code) || r.prefix_code,
      label: r.thai_name || r.display_name || '-',
      sublabel: r.eng_name || undefined,
      raw: r,
    }))
}

async function fetchSimpleLiveOptions(
  endpoint: string,
  query: string,
  maxResults = DEFAULT_MAX,
  useShortNameSublabel = false,
): Promise<AS400LiveSearchOption<SimpleLookupItem>[]> {
  const qs = new URLSearchParams({ limit: '50' })
  if (query.trim()) qs.set('search', query.trim())
  const res = await fetch(`${GL_API_BASE}${endpoint}?${qs.toString()}`)
  if (!res.ok) return []
  const json = await res.json()
  const raw: Record<string, unknown>[] = Array.isArray(json?.items) ? json.items : []
  return raw
    .map((r) => {
      const code = String(r.code ?? '').trim()
      const thaiName = String(r.thai_name ?? '').trim()
      const engName = String(r.eng_name ?? '').trim()
      const shortName = String(r.short_name ?? '').trim()
      const displayName = String(r.display_name ?? thaiName ?? engName ?? code).trim()
      return {
        code,
        thai_name: thaiName,
        eng_name: engName || undefined,
        short_name: shortName || undefined,
        display_name: displayName || code,
      }
    })
    .filter((r) => Boolean(r.code))
    .sort((a, b) => as400SortCompare(a.code, b.code))
    .slice(0, maxResults)
    .map((r, i) => ({
      key: `${r.code}-${i}`,
      code: r.code,
      label: r.thai_name || r.display_name || '-',
      sublabel: useShortNameSublabel ? r.short_name : r.eng_name,
      raw: r,
    }))
}

export function fetchGlDocCodeLiveOptions(query: string, maxResults = DEFAULT_MAX) {
  return fetchSimpleLiveOptions('/lookups/doc-codes', query, maxResults, true)
}

export function fetchGlVendorLiveOptions(query: string, maxResults = DEFAULT_MAX) {
  return fetchSimpleLiveOptions('/lookups/vendors', query, maxResults, false)
}

export function fetchGlCustomerLiveOptions(query: string, maxResults = DEFAULT_MAX) {
  return fetchSimpleLiveOptions('/lookups/customers', query, maxResults, false)
}

export function fetchGlItemLiveOptions(query: string, maxResults = DEFAULT_MAX) {
  return fetchSimpleLiveOptions('/lookups/items', query, maxResults, false)
}

export async function fetchGlAssetSubtypeLiveOptions(
  companyCode: string,
  branchCode: string,
  assetGroup: string,
  query: string,
  maxResults = DEFAULT_MAX,
): Promise<AS400LiveSearchOption<GlAssetSubtypeLookupItem>[]> {
  if (!assetGroup.trim()) return []
  const qs = new URLSearchParams({
    company_code: companyCode || '99',
    branch_code: branchCode || '00',
    asset_group: assetGroup.trim().toUpperCase(),
  })
  if (query.trim()) qs.set('search', query.trim())
  const res = await fetch(`${GL_API_BASE}/glm210/subledger/asset-subtypes?${qs.toString()}`)
  if (!res.ok) return []
  const json = await res.json()
  const rows: GlAssetSubtypeLookupItem[] = Array.isArray(json?.items) ? json.items : []
  return rows
    .sort((a, b) => as400SortCompare(a.code, b.code))
    .slice(0, maxResults)
    .map((r, i) => ({
      key: `${r.code}-${i}`,
      code: r.code,
      label: r.thai_name || '-',
      sublabel: r.next_serial ? `ลำดับถัดไป ${r.next_serial}` : undefined,
      raw: r,
    }))
}

export async function fetchGlUndisposedAssetLiveOptions(
  companyCode: string,
  branchCode: string,
  assetGroup: string,
  disposeDate: string,
  query: string,
  maxResults = DEFAULT_MAX,
): Promise<AS400LiveSearchOption<GlUndisposedAssetLookupItem>[]> {
  const qs = new URLSearchParams({ company_code: companyCode || '99' })
  if (branchCode.trim()) qs.set('branch_code', branchCode.trim())
  if (assetGroup.trim()) qs.set('asset_group', assetGroup.trim().toUpperCase())
  if (disposeDate.trim()) qs.set('dispose_date', disposeDate.trim())
  if (query.trim()) qs.set('search', query.trim())
  const res = await fetch(`${GL_API_BASE}/glm210/subledger/undisposed-assets?${qs.toString()}`)
  if (!res.ok) return []
  const json = await res.json()
  const rows: GlUndisposedAssetLookupItem[] = Array.isArray(json?.items) ? json.items : []
  return rows.slice(0, maxResults).map((r, i) => ({
    key: `${r.asset_group}-${r.asset_type}-${r.asset_serial}-${i}`,
    code: r.barcode || `${r.asset_group}${r.asset_type}-${r.asset_serial}`,
    label: r.desc1 || r.account_name || '-',
    sublabel: r.net_value !== undefined ? `คงเหลือ ${r.net_value.toLocaleString('en-US', { minimumFractionDigits: 2 })}` : undefined,
    raw: r,
  }))
}
