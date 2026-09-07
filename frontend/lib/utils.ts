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
 */
export function as400SortKey(str: string | null | undefined): string {
  if (!str) return ""
  const s = str.trim().toUpperCase()
  // Translate digits '0'-'9' to ASCII characters after 'Z' (ASCII 65-90)
  // using chars 'u' to '~' (ASCII 117-126) so numbers sort strictly after uppercase letters
  const map: Record<string, string> = {
    "0": "u", "1": "v", "2": "w", "3": "x", "4": "y",
    "5": "z", "6": "{", "7": "|", "8": "}", "9": "~",
  }
  return s.replace(/[0-9]/g, (c) => map[c] || c)
}

export function as400SortCompare(a: string | null | undefined, b: string | null | undefined): number {
  return as400SortKey(a).localeCompare(as400SortKey(b))
}
