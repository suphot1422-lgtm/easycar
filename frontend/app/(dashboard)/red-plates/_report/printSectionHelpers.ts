import { fmtMoney, RedReportConfig, RedReportOptions } from "./types"

export interface BranchSection {
  key: string
  companyCode: string
  branchCode: string
  branchName: string
  branchNameEn?: string
  rows: Record<string, unknown>[]
}

export function groupByBranch(items: Record<string, unknown>[]): BranchSection[] {
  const sections: BranchSection[] = []
  let current: BranchSection | null = null
  for (const row of items) {
    const cmp = String(row.company_code || "")
    const brn = String(row.branch_code || "")
    const bnm = String(row.branch_name || brn)
    const bnmEn = String(row.branch_name_en || bnm)
    const key = `${cmp}-${brn}`
    if (!current || current.key !== key) {
      current = { key, companyCode: cmp, branchCode: brn, branchName: bnm, branchNameEn: bnmEn, rows: [] }
      sections.push(current)
    }
    current.rows.push(row)
  }
  return sections
}

export function resolveCompanyTitle(
  options: RedReportOptions,
  companyCode: string,
  isEn: boolean
): string {
  if (!companyCode || companyCode === "ALL") {
    return isEn ? "All Companies" : "ทุกบริษัท"
  }
  const hit = options.companies.find((c) => c.code === companyCode)
  if (hit) {
    return isEn ? (hit.eng_name || hit.name) : hit.name
  }
  return isEn ? `Company ${companyCode}` : `บริษัท ${companyCode}`
}

export function buildBranchSubtotalText(
  config: RedReportConfig,
  mode: string,
  isEn: boolean,
  sec: BranchSection
): string[] {
  const rows = sec.rows
  if (config.id === "rpr310") {
    const onHand = rows.filter((r) => String(r.status_code) === "1").length
    const used = rows.filter((r) => String(r.status_code) === "2").length
    return isEn
      ? [
          `On Hand: ${onHand.toLocaleString("th-TH")} Unit`,
          `Used: ${used.toLocaleString("th-TH")} Unit`,
          `Total By Branch (${sec.branchCode}): ${rows.length.toLocaleString("th-TH")} Unit`,
        ]
      : [
          `รวมพร้อมใช้งาน: ${onHand.toLocaleString("th-TH")} ป้าย`,
          `รวมกำลังใช้งาน: ${used.toLocaleString("th-TH")} ป้าย`,
          `รวมตามสาขา (${sec.branchCode}): ${rows.length.toLocaleString("th-TH")} ป้าย`,
        ]
  }
  if (config.id === "rpr320") {
    const lastRows = rows.filter((r) => Boolean(r.is_last_in_group))
    const onHand = lastRows.filter((r) => String(r.plate_status) === "ON HAND").length
    const err = lastRows.filter((r) => String(r.plate_status) === "ERROR").length
    const used = lastRows.filter((r) => String(r.plate_status) === "ON USED" || String(r.plate_status) === "ERROR").length
    const parts = [
      `คืนป้ายแล้ว: ${onHand.toLocaleString("th-TH")} ป้าย`,
      `กำลังใช้งาน: ${used.toLocaleString("th-TH")} ป้าย`,
    ]
    if (err > 0) parts.push(`ข้อมูลไม่สมบูรณ์: ${err.toLocaleString("th-TH")} ป้าย`)
    parts.push(`รวมตามสาขา (${sec.branchCode}): ${lastRows.length.toLocaleString("th-TH")} ป้าย`)
    return parts
  }
  if (config.id === "rpr330") {
    if (mode === "1") {
      const advSum = rows.reduce((acc, r) => acc + (Number(r.advance_amt) || 0), 0)
      return [`รวมตามสาขา (${sec.branchCode}): ${rows.length} รายการ`, `ยอดเบิกทดรองรวม: ${fmtMoney(advSum)} บาท`]
    }
    const advRows = rows.filter((r) => String(r.row_kind) === "ADV")
    const payRows = rows.filter((r) => String(r.row_kind) === "PAY")
    const advUnits = advRows.reduce((acc, r) => acc + (Number(r.units) || 0), 0)
    const payUnits = payRows.reduce((acc, r) => acc + (Number(r.units) || 0), 0)
    const dr = rows.reduce((acc, r) => acc + (Number(r.debit_amt) || 0), 0)
    const cr = rows.reduce((acc, r) => acc + (Number(r.credit_amt) || 0), 0)
    if (mode === "3") {
      return [
        `รวมตามสาขา (${sec.branchCode}): ${advUnits.toLocaleString("th-TH")} คัน`,
        `ยอดเบิกทดรองรวม: ${fmtMoney(dr)} บาท`,
      ]
    }
    return [
      `รวมตามสาขา (${sec.branchCode}): คงเหลือ ${(advUnits - payUnits).toLocaleString("th-TH")} คัน`,
      `เบิก ${fmtMoney(dr)}`,
      `คืน ${fmtMoney(cr)}`,
      `คงเหลือ ${fmtMoney(dr - cr)} บาท`,
    ]
  }
  if (config.id === "rpr340") {
    const s1 = rows.filter((r) => String(r.status_code) === "1")
    const s2 = rows.filter((r) => String(r.status_code) === "2")
    const s1Amt = s1.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
    const s2Amt = s2.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
    return [
      `รอเบิกเงินทดรอง: ${s1.length} รายการ (${fmtMoney(s1Amt)} บาท)`,
      `รอเคลียร์เงินทดรอง: ${s2.length} รายการ (${fmtMoney(s2Amt)} บาท)`,
      `รวมสาขา (${sec.branchCode}): ${fmtMoney(s1Amt + s2Amt)} บาท`,
    ]
  }
  if (config.id === "rpr350") {
    const dr = rows.reduce((acc, r) => acc + (Number(r.dr_amt) || 0), 0)
    const adv = rows.reduce((acc, r) => acc + (Number(r.adv_amt) || 0), 0)
    const cr = rows.reduce((acc, r) => acc + (Number(r.cr_amt) || 0), 0)
    const variance = rows.reduce((acc, r) => acc + (Number(r.variance_amt) || 0), 0)
    return [
      `รวมตามสาขา (${sec.branchCode}): เดบิต ${fmtMoney(dr)}`,
      `เบิกทดรอง ${fmtMoney(adv)}`,
      `เครดิต ${fmtMoney(cr)}`,
      `คงเหลือ ${fmtMoney(dr - cr)}`,
      `ส่วนต่าง ${fmtMoney(variance)} บาท`,
    ]
  }
  const amt = rows.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
  return [`รวมตามสาขา (${sec.branchCode}): ${rows.length} รายการ`, `ยอดเงินรวม: ${fmtMoney(amt)} บาท`]
}
