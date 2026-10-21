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

/**
 * มาตรฐานการจัดรูปแบบเลขที่เอกสาร 6 หลักของ AS/400 (Strict 6-Digit Document Number)
 * เติม 0 ด้านหน้าให้ครบ 6 หลักเสมอ (เช่น 10459 -> "010459", 10046 -> "010046")
 * โครงสร้าง AS/400: MM (เดือน 2 หลัก 01-12) + NNNN (เลขรัน 4 หลัก 0001-9999)
 * ป้องกันการสับสนระหว่างเดือน 1 (มกราคม: 010xxx) กับเดือน 10 (ตุลาคม: 100xxx)
 */
export function formatDocNo(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return ""
  const str = String(value).trim()
  if (!str) return ""
  // ถ้าเป็นตัวเลขล้วนและมีความยาว 1-5 หลัก ให้ pad ด้วย 0 ให้ครบ 6 หลัก
  if (/^\d{1,5}$/.test(str)) {
    return str.padStart(6, "0")
  }
  return str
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
 * AS/400 EBCDIC Natural Collation Sorting Helper
 * 1. In AS/400 (EBCDIC encoding), Letters (A-Z) ALWAYS sort before Numbers (0-9).
 * 2. Numbers are compared naturally by numeric value (e.g. 3, 7, 8, 9 < 10, 11, 12).
 */
export function as400SortCompare(a: string | null | undefined, b: string | null | undefined): number {
  const sa = (a ?? "").toString().trim().toUpperCase()
  const sb = (b ?? "").toString().trim().toUpperCase()
  if (sa === sb) return 0
  if (!sa) return -1
  if (!sb) return 1

  const re = /(\d+|\D+)/g
  const chunksA = sa.match(re) || []
  const chunksB = sb.match(re) || []
  const minLen = Math.min(chunksA.length, chunksB.length)

  for (let i = 0; i < minLen; i++) {
    const ca = chunksA[i]
    const cb = chunksB[i]
    if (ca === cb) continue

    const isNumA = /^\d+$/.test(ca)
    const isNumB = /^\d+$/.test(cb)

    // Rule 1: Letters / non-digits come BEFORE digits (AS/400 EBCDIC standard)
    if (!isNumA && isNumB) return -1
    if (isNumA && !isNumB) return 1

    // Rule 2: If both are digits, compare numerically (3 < 10, 7 < 10, etc.)
    if (isNumA && isNumB) {
      const na = BigInt(ca)
      const nb = BigInt(cb)
      if (na !== nb) return na < nb ? -1 : 1
      if (ca.length !== cb.length) return ca.length - cb.length
    }

    // Rule 3: If both are non-digits, compare character by character
    if (ca !== cb) {
      return ca < cb ? -1 : 1
    }
  }

  return chunksA.length - chunksB.length
}

export function as400SortKey(str: string | null | undefined): string {
  if (!str) return ""
  const s = str.trim().toUpperCase()
  const re = /(\d+|\D+)/g
  const chunks = s.match(re) || []
  let key = ""
  for (const c of chunks) {
    if (/^\d+$/.test(c)) {
      key += "1_" + c.padStart(10, "0") + "_"
    } else {
      key += "0_" + c + "_"
    }
  }
  return key
}

/**
 * แปลงจำนวนเงินเป็นตัวหนังสือภาษาไทย (Thai Baht Text)
 * ตามมาตรฐาน AS/400 (AMTNO$) เช่น "หนึ่งแสนเจ็ดหมื่นบาทถ้วน"
 */
export function thaiBahtText(num: number | string | null | undefined): string {
  if (num === null || num === undefined || num === "") return "ศูนย์บาทถ้วน"
  const n = typeof num === "string" ? parseFloat(num.replace(/,/g, "")) : num
  if (isNaN(n) || n === 0) return "ศูนย์บาทถ้วน"

  const thaiDigits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"]
  const thaiPositions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"]

  const [intStr, decStr = ""] = Math.abs(n).toFixed(2).split(".")

  function convertGroup(digits: string): string {
    let res = ""
    const len = digits.length
    for (let i = 0; i < len; i++) {
      const d = parseInt(digits[i], 10)
      const pos = len - i - 1
      if (d === 0) continue

      if (pos === 0 && d === 1 && len > 1) {
        res += "เอ็ด"
      } else if (pos === 1 && d === 2) {
        res += "ยี่สิบ"
      } else if (pos === 1 && d === 1) {
        res += "สิบ"
      } else {
        res += thaiDigits[d] + thaiPositions[pos]
      }
    }
    return res
  }

  let intText = ""
  let tempInt = intStr
  let chunkCount = 0
  while (tempInt.length > 0) {
    const chunk = tempInt.slice(-6)
    tempInt = tempInt.slice(0, -6)
    const converted = convertGroup(chunk)
    if (converted) {
      intText = converted + (chunkCount > 0 ? "ล้าน" : "") + intText
    }
    chunkCount++
  }

  if (!intText) intText = "ศูนย์"

  let decText = ""
  const decVal = parseInt(decStr.slice(0, 2), 10)
  if (decVal > 0) {
    decText = convertGroup(decStr.slice(0, 2)) + "สตางค์"
  } else {
    decText = "ถ้วน"
  }

  const prefix = n < 0 ? "ลบ" : ""
  return `${prefix}${intText}บาท${decText}`
}

