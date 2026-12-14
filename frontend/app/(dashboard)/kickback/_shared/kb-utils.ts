import { getKickbackApiBase } from "@/lib/system-visibility"

export interface KbOptionItem {
  code: string
  name_th: string
  name_en: string
  va1?: number
  va2?: number
  abbr?: string
  gl_account?: string
  gl_prefix?: string
}

export interface KbTypeOption {
  code: string
  dcd_kb3: string
  dcd_ar: string
  label: string
  ar_acc: string
  rev_acc: string
  doc_prefix: string
}

export interface KbOptionsResponse {
  companies: KbOptionItem[]
  branches: KbOptionItem[]
  departments: KbOptionItem[]
  banks: KbOptionItem[]
  warehouses: KbOptionItem[]
  salesmen: KbOptionItem[]
  routes: KbOptionItem[]
  colors: KbOptionItem[]
  vat_pct: number
  wht_pct: number
  lock_date: string
  kb_types: KbTypeOption[]
  visibility: { visible: boolean }
}

export async function kbFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const base = getKickbackApiBase()
  const isFormData = typeof FormData !== "undefined" && options?.body instanceof FormData
  const res = await fetch(`${base}/kickback${path}`, {
    ...options,
    headers: isFormData
      ? { ...options?.headers }
      : { "Content-Type": "application/json", ...options?.headers },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ" }))
    throw new Error(err.detail || `ข้อผิดพลาด HTTP ${res.status}`)
  }
  return res.json()
}

export function fmtMoney(val: number | null | undefined): string {
  const n = Number(val || 0)
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function todayDmy(): string {
  const d = new Date()
  const dd = String(d.getDate()).padStart(2, "0")
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear() % 100).padStart(2, "0")
  return `${dd}/${mm}/${yy}`
}

export function firstOfMonthDmy(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const yy = String(d.getFullYear() % 100).padStart(2, "0")
  return `01/${mm}/${yy}`
}

export function currentMmYy(): { mm: number; yy: number } {
  const d = new Date()
  return { mm: d.getMonth() + 1, yy: d.getFullYear() % 100 }
}

export function exportCsvRows(filename: string, headers: string[], rows: (string | number)[][]): void {
  const esc = (v: string | number) => {
    const s = String(v ?? "")
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s
  }
  const lines = [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))]
  const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
