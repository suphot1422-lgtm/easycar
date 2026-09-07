import { type ClassValue, clsx } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatNumber(value: number | string | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || value === "") return "-"
  const num = typeof value === "string" ? parseFloat(value.replace(/,/g, "")) : value
  if (isNaN(num)) return String(value)
  return num.toLocaleString("th-TH", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

export function formatCurrency(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === "") return "0.00"
  const num = typeof value === "string" ? parseFloat(value.replace(/,/g, "")) : value
  if (isNaN(num)) return "0.00"
  return num.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

export function parseAmount(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0
  if (typeof value === "number") return isNaN(value) ? 0 : value
  const cleaned = value.replace(/,/g, "").trim()
  const num = parseFloat(cleaned)
  return isNaN(num) ? 0 : num
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "-"
  return new Date(date).toLocaleDateString("th-TH", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
}

/**
 * AS/400 EBCDIC Collation Sorting Helper
 * In AS/400 (EBCDIC encoding), Letters (A-Z) ALWAYS sort before Numbers (0-9).
 * Collation order: Symbols < Uppercase Letters (A-Z) < Digits (0-9).
 */
function getEbcdicWeight(ch: string): number {
  const code = ch.charCodeAt(0)
  if (code >= 65 && code <= 90) return code // A-Z: 65-90
  if (code >= 97 && code <= 122) return code - 32 // a-z -> A-Z
  if (code >= 48 && code <= 57) return 1000 + code // 0-9: 1048-1057 (strictly after letters)
  if (code > 127) return 2000 + code // Unicode / Thai characters
  return code // punctuation / symbols < 65
}

export function as400SortKey(str: string | null | undefined): string {
  if (!str) return ""
  const s = str.trim().toUpperCase()
  let key = ""
  for (let i = 0; i < s.length; i++) {
    key += getEbcdicWeight(s[i]).toString(16).padStart(4, "0")
  }
  return key
}

export function as400SortCompare(a: string | null | undefined, b: string | null | undefined): number {
  const sa = (a ?? "").toString().trim().toUpperCase()
  const sb = (b ?? "").toString().trim().toUpperCase()
  const minLen = Math.min(sa.length, sb.length)
  for (let i = 0; i < minLen; i++) {
    const wa = getEbcdicWeight(sa[i])
    const wb = getEbcdicWeight(sb[i])
    if (wa !== wb) return wa - wb
  }
  return sa.length - sb.length
}

