import { GroupByConfig, ReportColumnDef, fmtMoney } from "./types"

export interface RowGroupMeta {
  groupKey: string
  groupIndex: number
  isFirstInGroup: boolean
  isLastInGroup: boolean
  groupCount: number
  groupSubtotal: number
  groupLabel: string
}

export function isGroupByActive(
  groupBy: GroupByConfig | undefined,
  option: string,
  select: string
): boolean {
  if (!groupBy) return false
  if (groupBy.whenOption && option !== groupBy.whenOption) return false
  if (groupBy.whenSelect && select !== groupBy.whenSelect) return false
  return true
}

export function computeGroupMeta(
  items: Record<string, unknown>[],
  groupBy?: GroupByConfig
): RowGroupMeta[] {
  if (!groupBy || items.length === 0) return []

  const meta: RowGroupMeta[] = []
  let groupIndex = -1
  let prevKey: string | null = null
  let groupStart = 0
  let subtotal = 0
  let count = 0

  const finalizeGroup = (endExclusive: number) => {
    for (let j = groupStart; j < endExclusive; j++) {
      meta[j].groupCount = count
      meta[j].groupSubtotal = Math.round(subtotal * 100) / 100
      meta[j].isLastInGroup = j === endExclusive - 1
    }
  }

  for (let i = 0; i < items.length; i++) {
    const row = items[i]
    const rawKey = row[groupBy.key]
    const key = rawKey !== null && rawKey !== undefined ? String(rawKey).trim() : ""
    const isNew = prevKey === null || key !== prevKey

    if (isNew) {
      if (prevKey !== null) finalizeGroup(i)
      groupIndex += 1
      groupStart = i
      subtotal = 0
      count = 0
      prevKey = key
    }

    count += 1
    if (groupBy.subtotalKey) {
      subtotal += Number(row[groupBy.subtotalKey]) || 0
    }

    const labelVal = groupBy.label ? row[groupBy.label] : key
    meta.push({
      groupKey: key,
      groupIndex,
      isFirstInGroup: isNew,
      isLastInGroup: false,
      groupCount: 0,
      groupSubtotal: 0,
      groupLabel: labelVal !== null && labelVal !== undefined && String(labelVal).trim() !== "" ? String(labelVal) : key || "-",
    })
  }

  finalizeGroup(items.length)
  return meta
}

export function getDetailRows(
  detailType: "freebies" | "payments" | "gl_lines" | null | undefined,
  row: Record<string, unknown>
): Record<string, unknown>[] {
  if (!detailType) return []
  const field = detailType === "gl_lines" ? "lines" : detailType
  const arr = row[field]
  return Array.isArray(arr) ? (arr as Record<string, unknown>[]) : []
}

export function buildExcelDetailRows(
  detailType: "freebies" | "payments" | "gl_lines" | null | undefined,
  row: Record<string, unknown>
): (string | number)[][] {
  const list = getDetailRows(detailType, row)
  if (list.length === 0) return []

  if (detailType === "freebies") {
    return list.map((it) => [
      "↳ ของแถม",
      String(it.code || "-"),
      String(it.name || "-"),
      `จำนวน ${Number(it.qty) || 0}`,
      Number(it.amount) || 0,
    ])
  }

  if (detailType === "payments") {
    return [
      ["↳ รับชำระ", "ขั้น", "เลขที่ใบเสร็จ", "วันที่รับ", "ประเภทเงินรับ", "ธนาคาร / เลขเช็ค", "เดบิต", "เครดิต"],
      ...list.map((p) => [
        "",
        String(p.stage || "-"),
        String(p.doc_no || "-"),
        String(p.doc_date || "-"),
        String(p.receive_type || "-"),
        [p.bank_code, p.cheque_no].filter(Boolean).join(" ") || "-",
        Number(p.dr_amt) || 0,
        Number(p.cr_amt) || 0,
      ]),
    ]
  }

  if (detailType === "gl_lines") {
    return [
      [
        "↳ ลงบัญชี",
        "รหัสบัญชี",
        "ชื่อบัญชี",
        "รหัสย่อย",
        "ก่อนขาย (เดบิต)",
        "ก่อนขาย (เครดิต)",
        "อนุมัติ (เดบิต)",
        "อนุมัติ (เครดิต)",
        "หลังขาย (เดบิต)",
        "หลังขาย (เครดิต)",
        "คงเหลือ",
      ],
      ...list.map((ln) => [
        "",
        String(ln.account_code || "-"),
        String(ln.account_name || "-"),
        String(ln.prefix || "-"),
        Number(ln.bef_dr) || 0,
        Number(ln.bef_cr) || 0,
        Number(ln.app_dr) || 0,
        Number(ln.app_cr) || 0,
        Number(ln.aft_dr) || 0,
        Number(ln.aft_cr) || 0,
        Number(ln.balance) || 0,
      ]),
    ]
  }

  return []
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

export function buildDetailPrintHtml(
  detailType: "freebies" | "payments" | "gl_lines" | null | undefined,
  row: Record<string, unknown>
): string {
  const list = getDetailRows(detailType, row)
  if (list.length === 0) return ""

  if (detailType === "freebies") {
    const itemsHtml = list
      .map(
        (it) =>
          `<span class="detail-chip">${escapeHtml(String(it.code || ""))} — ${escapeHtml(String(it.name || ""))} (x${Number(it.qty) || 0}): <strong class="mono">${fmtMoney(it.amount)}</strong></span>`
      )
      .join(" ")
    return `<div class="detail-box"><strong>รายการของแถม/อุปกรณ์ (${list.length} รายการ):</strong> ${itemsHtml}</div>`
  }

  if (detailType === "payments") {
    const rows = list
      .map(
        (p) =>
          `<tr><td class="mono">${escapeHtml(String(p.stage || "-"))}</td><td class="mono">${escapeHtml(String(p.doc_no || "-"))}</td><td class="center mono">${escapeHtml(String(p.doc_date || "-"))}</td><td>${escapeHtml(String(p.receive_type || "-"))}</td><td class="mono">${escapeHtml([p.bank_code, p.cheque_no].filter(Boolean).join(" ") || "-")}</td><td class="right mono">${fmtMoney(p.dr_amt)}</td><td class="right mono">${fmtMoney(p.cr_amt)}</td></tr>`
      )
      .join("")
    return `<table class="sub-table"><thead><tr><th>ขั้น</th><th>เลขที่ใบเสร็จ</th><th class="center">วันที่รับ</th><th>ประเภทเงินรับ</th><th>ธนาคาร / เลขเช็ค</th><th class="right">เดบิต</th><th class="right">เครดิต</th></tr></thead><tbody>${rows}</tbody></table>`
  }

  if (detailType === "gl_lines") {
    const rows = list
      .map(
        (ln) =>
          `<tr><td class="mono">${escapeHtml(String(ln.account_code || "-"))}</td><td>${escapeHtml(String(ln.account_name || "-"))}</td><td class="center mono">${escapeHtml(String(ln.prefix || "-"))}</td><td class="right mono">${fmtMoney(ln.bef_dr)}</td><td class="right mono">${fmtMoney(ln.bef_cr)}</td><td class="right mono">${fmtMoney(ln.app_dr)}</td><td class="right mono">${fmtMoney(ln.app_cr)}</td><td class="right mono">${fmtMoney(ln.aft_dr)}</td><td class="right mono">${fmtMoney(ln.aft_cr)}</td><td class="right mono"><strong>${fmtMoney(ln.balance)}</strong></td></tr>`
      )
      .join("")
    return `<table class="sub-table"><thead><tr><th>รหัสบัญชี</th><th>ชื่อบัญชี</th><th class="center">รหัสย่อย</th><th class="right">ก่อนขาย (เดบิต)</th><th class="right">ก่อนขาย (เครดิต)</th><th class="right">อนุมัติ (เดบิต)</th><th class="right">อนุมัติ (เครดิต)</th><th class="right">หลังขาย (เดบิต)</th><th class="right">หลังขาย (เครดิต)</th><th class="right">คงเหลือ</th></tr></thead><tbody>${rows}</tbody></table>`
  }

  return ""
}

export function findSubtotalColIndex(columns: ReportColumnDef[], subtotalKey?: string): number {
  if (!subtotalKey) return -1
  return columns.findIndex((c) => c.key === subtotalKey)
}
