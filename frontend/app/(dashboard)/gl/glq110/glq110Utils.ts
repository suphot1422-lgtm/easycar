import { formatDocNo } from "@/lib/utils"
import { GLQ_MODE_CONFIG, GLQMode, GlqRow } from "./types"

export const PAGE_SIZE = 10

export function normalizeYear2(yr: string | number | undefined | null): string {
  const s = String(yr ?? "").trim()
  if (!s) return String(new Date().getFullYear()).slice(-2)
  const digits = s.replace(/\D/g, "")
  if (digits.length >= 4) return digits.slice(-2)
  return digits.padStart(2, "0")
}

export function formatYearThaiLabel(yr: string | number): string {
  const yr2 = normalizeYear2(yr)
  const n = parseInt(yr2, 10)
  if (Number.isNaN(n)) return yr2
  const ce = n >= 70 ? 1900 + n : 2000 + n
  const be = ce + 543
  return `${be} (${yr2})`
}

export function formatSignedAmount(
  val: number | undefined | null,
  blankIfZero = false
): string {
  const num = Number(val ?? 0)
  if (blankIfZero && Math.abs(num) < 0.005) return ""
  const absStr = Math.abs(num).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return num < 0 ? `${absStr}-` : absStr
}

export function translateF3Narration(
  raw: string | undefined | null,
  rowType?: string
): string {
  if (rowType === "BALANCE_FORWARD") return "ยอดยกมา"
  if (rowType === "BALANCE_LEFT") return "ยอดคงเหลือ"
  const s = String(raw ?? "").trim()
  const upper = s.toUpperCase()
  if (upper === "BALANCE FORWARD") return "ยอดยกมา"
  if (upper === "BALANCE LEFT") return "ยอดคงเหลือ"
  return s || "-"
}

export function getActTypeThaiLabel(
  code?: string,
  backendLabel?: string
): string {
  if (backendLabel && !/^[A-Z]$/i.test(backendLabel.trim())) {
    return backendLabel.trim()
  }
  const c = String(code ?? "").trim().toUpperCase()
  if (c === "R") return "รายละเอียด"
  if (c === "H") return "หัวข้อ"
  if (c === "T") return "รวมยอด"
  return c || "-"
}

export function getSttTypeThaiLabel(
  code?: string,
  backendLabel?: string
): string {
  if (backendLabel && !/^[A-Z]$/i.test(backendLabel.trim())) {
    return backendLabel.trim()
  }
  const c = String(code ?? "").trim().toUpperCase()
  if (c === "B") return "งบดุล"
  if (c === "P") return "กำไรขาดทุน"
  return c || "-"
}

export function getGlqRowKey(mode: GLQMode, row: GlqRow, idx: number): string {
  if (mode === "F1") {
    return `F1-${row.compact_account_code || row.full_account_code || idx}`
  }
  if (mode === "F2") {
    return `F2-${row.doc_code || ""}-${row.doc_no || ""}-${row.seq_no ?? idx}`
  }
  if (mode === "F3") {
    return `F3-${row.row_type || "TX"}-${row.doc_code || ""}-${row.doc_no || ""}-${row.seq_no ?? idx}`
  }
  return `${mode}-${row.account_code || ""}-${row.prefix_code_raw || row.prefix_code || ""}-${idx}`
}

export function annotateGroupedRows(mode: GLQMode, items: GlqRow[]): GlqRow[] {
  if (mode === "F2") {
    let groupIdx = 0
    return items.map((row, idx) => {
      const prev = idx > 0 ? items[idx - 1] : null
      const currDocKey = `${row.doc_code || ""}-${row.doc_no || ""}`
      const prevDocKey = prev ? `${prev.doc_code || ""}-${prev.doc_no || ""}` : ""
      const isFirst = idx === 0 || currDocKey !== prevDocKey
      if (idx > 0 && isFirst) groupIdx += 1
      const docFmt = row.doc_no ? formatDocNo(row.doc_no) : ""
      return {
        ...row,
        groupIndex: groupIdx,
        isFirstInGroup: isFirst,
        suppressedDocNo: isFirst ? docFmt : "",
        suppressedDocDate: isFirst
          ? row.doc_date_formatted || row.display_doc_date || ""
          : "",
      }
    })
  }

  if (mode === "F3") {
    let groupIdx = 0
    let prevTxKey = ""
    return items.map((row) => {
      if (row.row_type === "BALANCE_FORWARD" || row.row_type === "BALANCE_LEFT") {
        return { ...row, groupIndex: 0, isFirstInGroup: true }
      }
      const txKey = `${row.doc_code || ""}-${row.doc_no || ""}-${row.doc_date_formatted || row.display_date || ""}`
      const isFirst = !prevTxKey || txKey !== prevTxKey
      if (prevTxKey && isFirst) groupIdx += 1
      prevTxKey = txKey
      return { ...row, groupIndex: groupIdx, isFirstInGroup: isFirst }
    })
  }

  if (mode === "F4") {
    let groupIdx = 0
    return items.map((row, idx) => {
      const prev = idx > 0 ? items[idx - 1] : null
      const isFirst = idx === 0 || row.account_code !== prev?.account_code
      if (idx > 0 && isFirst) groupIdx += 1
      return { ...row, groupIndex: groupIdx, isFirstInGroup: isFirst }
    })
  }

  return items.map((row, idx) => ({
    ...row,
    groupIndex: idx,
    isFirstInGroup: true,
  }))
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function exportGlqToExcel(params: {
  mode: GLQMode
  items: GlqRow[]
  companyCode: string
  companyName: string
  branchCode: string
  branchName: string
  year: string
  period: number
}): void {
  const { mode, items, companyCode, companyName, branchCode, branchName, year, period } = params
  if (!items.length) return

  let headers: string[] = []
  let rowsHtml = ""

  if (mode === "F1") {
    headers = ["#", "สถานะ", "รหัสบัญชี", "ชื่อบัญชี (ภาษาไทย)", "ชื่อบัญชี (ภาษาอังกฤษ)", "ลักษณะบัญชี", "ประเภตรงบ"]
    rowsHtml = items
      .map((r, i) => `<tr><td>${i + 1}</td><td>${r.status === "I" ? "ยกเลิก" : "ปกติ"}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.full_account_code || r.account_code)}</td><td>${escapeHtml(r.thai_name)}</td><td>${escapeHtml(r.eng_name)}</td><td>${escapeHtml(getActTypeThaiLabel(r.act_code || r.ac_code, r.act_label))}</td><td>${escapeHtml(getSttTypeThaiLabel(r.stt_code || r.st_code, r.stt_label))}</td></tr>`)
      .join("")
  } else if (mode === "F2") {
    headers = ["#", "สถานะ", "เลขที่เอกสาร", "วันที่", "รหัสหน่วยงาน", "รหัสบัญชี", "ชื่อบัญชี / คำอธิบาย", "เดบิต", "เครดิต"]
    rowsHtml = items
      .map((r, i) => `<tr><td>${i + 1}</td><td>${r.status === "I" ? "ยกเลิก" : "ปกติ"}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.doc_no ? formatDocNo(r.doc_no) : "")}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.doc_date_formatted || r.display_doc_date)}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.prefix_code)}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.account_code)}</td><td>${escapeHtml(r.description || r.account_name)}${r.narration ? ` (${escapeHtml(r.narration)})` : ""}</td><td>${r.debit ? Number(r.debit).toFixed(2) : ""}</td><td>${r.credit ? Number(r.credit).toFixed(2) : ""}</td></tr>`)
      .join("")
  } else if (mode === "F3") {
    headers = ["#", "สถานะ", "วันที่", "รหัสเอกสาร", "เลขที่เอกสาร", "รหัสหน่วยงาน", "คำอธิบายรายการ", "เดบิต", "เครดิต", "ยอดคงเหลือ"]
    rowsHtml = items
      .map((r, i) => `<tr><td>${i + 1}</td><td>${r.status === "I" ? "ยกเลิก" : "ปกติ"}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.doc_date_formatted || r.display_date)}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.doc_code)}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.doc_no ? formatDocNo(r.doc_no) : "")}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.prefix_code)}</td><td>${escapeHtml(translateF3Narration(r.narration, r.row_type))}</td><td>${r.debit ? Number(r.debit).toFixed(2) : ""}</td><td>${r.credit ? Number(r.credit).toFixed(2) : ""}</td><td>${r.running_balance !== undefined ? Number(r.running_balance).toFixed(2) : ""}</td></tr>`)
      .join("")
  } else if (mode === "F4") {
    headers = ["#", "สถานะ", "รหัสบัญชี", "รหัสหน่วยงาน", "ชื่อบัญชี", "ยอดประจำงวด", "ยอดสะสมต้นปี"]
    rowsHtml = items
      .map((r, i) => `<tr><td>${i + 1}</td><td>${r.status === "I" ? "ยกเลิก" : "ปกติ"}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.account_code)}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.prefix_code)}</td><td>${escapeHtml(r.account_name)}${r.prefix_name ? ` (${escapeHtml(r.prefix_name)})` : ""}</td><td>${Number(r.current_month_amount || 0).toFixed(2)}</td><td>${Number(r.ytd_amount || 0).toFixed(2)}</td></tr>`)
      .join("")
  } else {
    headers = ["#", "สถานะ", "รหัสบัญชี", "ชื่อบัญชี", "ลักษณะบัญชี", "ประเภตรงบ", "ยอดประจำงวด", "ยอดสะสมต้นปี"]
    rowsHtml = items
      .map((r, i) => `<tr><td>${i + 1}</td><td>${r.status === "I" ? "ยกเลิก" : "ปกติ"}</td><td style="mso-number-format:'\\@'">${escapeHtml(r.account_code)}</td><td>${escapeHtml(r.account_name)}</td><td>${escapeHtml(getActTypeThaiLabel(r.ac_code || r.act_code))}</td><td>${escapeHtml(getSttTypeThaiLabel(r.sc_code || r.stt_code))}</td><td>${Number(r.current_month_amount || 0).toFixed(2)}</td><td>${Number(r.ytd_amount || 0).toFixed(2)}</td></tr>`)
      .join("")
  }

  const title = GLQ_MODE_CONFIG[mode].thaiTitle
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="UTF-8"></head><body><h3>สอบถามข้อมูลระบบบัญชีแยกประเภท — ${escapeHtml(title)}</h3><p>บริษัท: ${escapeHtml(companyCode)} ${escapeHtml(companyName)} | สาขา: ${escapeHtml(branchCode || "ทั้งหมด")} ${escapeHtml(branchName)} | ปีบัญชี: ${escapeHtml(formatYearThaiLabel(year))} | งวดที่: ${String(period).padStart(2, "0")}</p><table border="1"><thead><tr>${headers.map((h) => `<th style="background:#e2e8f0;font-weight:bold">${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${rowsHtml}</tbody></table></body></html>`

  const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `สอบถามบัญชีแยกประเภท_${title}_ปี${normalizeYear2(year)}_งวด${String(period).padStart(2, "0")}.xls`
  a.click()
  URL.revokeObjectURL(url)
}
