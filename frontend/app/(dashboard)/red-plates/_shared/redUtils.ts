export const RED_API_BASE = "/api/v1/red-plates"

/**
 * คืนค่าวันที่เริ่มต้นของเดือนปัจจุบันในรูปแบบ DD/MM/YY (เช่น "01/12/26")
 */
export function getMonthStartDmy(): string {
  const now = new Date()
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `01/${mm}/${yy}`
}

/**
 * คืนค่าวันที่ปัจจุบันในรูปแบบ DD/MM/YY (เช่น "14/12/26")
 */
export function getTodayDmy(): string {
  const now = new Date()
  const dd = String(now.getDate()).padStart(2, "0")
  const mm = String(now.getMonth() + 1).padStart(2, "0")
  const yy = String(now.getFullYear()).slice(-2)
  return `${dd}/${mm}/${yy}`
}

/**
 * คืนค่าช่วงวันที่เริ่มต้น: วันที่ 1 ของเดือนปัจจุบัน ถึง วันนี้ (DD/MM/YY)
 */
export function getDefaultDateRangeDmy(): { from: string; to: string } {
  return { from: getMonthStartDmy(), to: getTodayDmy() }
}

/**
 * แปลง DD/MM/YY (หรือ DDMMYY / YYMMDD) เป็นรหัสตัวเลข YYMMDD สำหรับส่ง API
 */
export function dmyToApiYymmdd(value: string | null | undefined): string {
  if (!value) return ""
  const clean = value.trim()
  if (!clean) return ""
  if (clean.includes("/") || clean.includes("-")) {
    const sep = clean.includes("/") ? "/" : "-"
    const parts = clean.split(sep)
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        const yy = parts[0].slice(-2).padStart(2, "0")
        const mm = parts[1].padStart(2, "0")
        const dd = parts[2].padStart(2, "0")
        return `${yy}${mm}${dd}`
      }
      const dd = parts[0].padStart(2, "0")
      const mm = parts[1].padStart(2, "0")
      const yy = parts[2].slice(-2).padStart(2, "0")
      return `${yy}${mm}${dd}`
    }
  }
  if (/^\d{6}$/.test(clean)) {
    return `${clean.slice(4, 6)}${clean.slice(2, 4)}${clean.slice(0, 2)}`
  }
  return ""
}

/**
 * แปลงค่าวันที่จาก API (YYMMDD ตัวเลข/ข้อความ, YYYYMMDD, หรือ DD/MM/YY) เป็น DD/MM/YY
 */
export function apiDateToDmy(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "" || value === 0 || value === "0") {
    return ""
  }
  const s = String(value).trim()
  if (s.includes("/")) return s
  if (/^\d{1,6}$/.test(s)) {
    const z = s.padStart(6, "0")
    return `${z.slice(4, 6)}/${z.slice(2, 4)}/${z.slice(0, 2)}`
  }
  if (/^\d{8}$/.test(s)) {
    return `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(2, 4)}`
  }
  return s
}

/**
 * แปลง DD/MM/YY เป็นตัวเลข DDMMYY (6 หลัก) สำหรับกรณีที่ API รับรูปแบบ DDMMYY
 */
export function dmyToDdmmyyNum(value: string | null | undefined): string {
  const dmy = apiDateToDmy(value)
  if (!dmy || !dmy.includes("/")) return ""
  const [dd, mm, yy] = dmy.split("/")
  return `${dd.padStart(2, "0")}${mm.padStart(2, "0")}${yy.slice(-2).padStart(2, "0")}`
}

/**
 * จัดรูปแบบจำนวนเงินแบบไทยมีทศนิยม 2 ตำแหน่ง (เช่น 3,000.00)
 */
export function fmtThaiMoney(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "0.00"
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : Number(val)
  if (!Number.isFinite(num)) return "0.00"
  return num.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
}

/**
 * จัดรูปแบบตัวเลขจำนวนเต็มแบบไทย (เช่น 1,250)
 */
export function fmtThaiInt(val: number | string | null | undefined): string {
  if (val === null || val === undefined || val === "") return "0"
  const num = typeof val === "string" ? parseFloat(val.replace(/,/g, "")) : Number(val)
  if (!Number.isFinite(num)) return "0"
  return Math.trunc(num).toLocaleString("th-TH")
}

/**
 * แปลงข้อความตัวเลข (อาจมีเครื่องหมายจุลภาค) เป็น float ปลอดภัย
 */
export function parseMoneyInput(val: string | number | null | undefined): number {
  if (val === null || val === undefined || val === "") return 0
  if (typeof val === "number") return Number.isFinite(val) ? val : 0
  const cleaned = val.replace(/,/g, "").trim()
  const parsed = parseFloat(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}
