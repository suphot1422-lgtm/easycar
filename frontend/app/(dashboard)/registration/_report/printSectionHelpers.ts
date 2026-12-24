import { fmtMoney, RegReportConfig, RegReportOptions } from "./types"

export interface BranchGroupSection {
  key: string
  companyCode: string
  branchCode: string
  branchName: string
  rows: Record<string, unknown>[]
}

export function resolveCompanyTitle(
  options: RegReportOptions,
  companyCode: string,
  lockedNote?: string
): string {
  if (lockedNote && (!companyCode || companyCode === "ALL")) {
    return "บริษัท ระยองอีซูซุเซลส์ จำกัด"
  }
  if (!companyCode || companyCode === "ALL") {
    return "บริษัท ระยองอีซูซุเซลส์ จำกัด (ทุกบริษัท)"
  }
  const hit = options.companies.find((c) => c.code === companyCode)
  if (hit?.name) return `${hit.code} — ${hit.name}`
  if (companyCode === "88") return "88 — บัญชีผู้บริหาร"
  if (companyCode === "99") return "99 — บริษัท ระยองอีซูซุเซลส์ จำกัด"
  return `บริษัท ${companyCode}`
}

export function groupRowsByBranch(
  configId: string,
  items: Record<string, unknown>[]
): BranchGroupSection[] {
  if (configId === "rgr110") {
    return [
      {
        key: "ALL",
        companyCode: "99",
        branchCode: "ALL",
        branchName: "ทุกสาขา",
        rows: items,
      },
    ]
  }
  const sections: BranchGroupSection[] = []
  let cur: BranchGroupSection | null = null
  for (const row of items) {
    const cmp = String(row.company_code || "")
    const brn = String(row.branch_code || "")
    const bname = String(row.branch_name || brn)
    const key = `${cmp}-${brn}`
    if (!cur || cur.key !== key) {
      cur = { key, companyCode: cmp, branchCode: brn, branchName: bname, rows: [] }
      sections.push(cur)
    }
    cur.rows.push(row)
  }
  return sections
}

function sumField(rows: Record<string, unknown>[], key: string): number {
  return rows.reduce((acc, r) => acc + (Number(r[key]) || 0), 0)
}

export function buildBranchFooterParts(
  config: RegReportConfig,
  mode: string,
  sec: BranchGroupSection
): string[] {
  const rows = sec.rows
  if (config.id === "rgr110") {
    return [
      `รวมทั้งหมด ${rows.length.toLocaleString("th-TH")} รายการ`,
      `ค่าจดทะเบียน: ${fmtMoney(sumField(rows, "reg_amt"))} บาท`,
      `ค่าใช้จ่ายอื่น: ${fmtMoney(sumField(rows, "other_amt"))} บาท`,
    ]
  }
  if (config.id === "rgr310" && mode === "2") {
    const balU = rows.reduce((a, r) => a + (r.is_last_in_group ? Number(r.bal_units) || 0 : 0), 0)
    const balA = rows.reduce((a, r) => a + (r.is_last_in_group ? Number(r.bal_amt) || 0 : 0), 0)
    return [
      `รวมสาขา ${sec.branchCode} (${sec.branchName})`,
      `คงเหลือ: ${balU.toLocaleString("th-TH")} คัน`,
      `จำนวนเงินคงเหลือ: ${fmtMoney(balA)} บาท`,
    ]
  }
  if (config.id === "rgr310") {
    return [
      `รวมสาขา ${sec.branchCode} (${sec.branchName}) — ${rows.length.toLocaleString("th-TH")} คัน`,
      `ค่าจดทะเบียน: ${fmtMoney(sumField(rows, "reg_amt"))}`,
      `อื่นๆ: ${fmtMoney(sumField(rows, "other_amt"))}`,
      `รวมเบิกทดรอง: ${fmtMoney(sumField(rows, "advance_amt"))}`,
      `ยอดใบสั่งขาย: ${fmtMoney(sumField(rows, "co_amt"))}`,
    ]
  }
  if (config.id === "rgr320") {
    return [
      `รวมสาขา ${sec.branchCode} (${sec.branchName}) — ${rows.length.toLocaleString("th-TH")} รายการ`,
      `ค่าจดทะเบียน: ${fmtMoney(sumField(rows, "reg_amt"))}`,
      `อื่นๆ: ${fmtMoney(sumField(rows, "other_amt"))}`,
      `รวมเบิก: ${fmtMoney(sumField(rows, "total_amt"))}`,
      `ยอดใบสั่งขาย: ${fmtMoney(sumField(rows, "co_amt"))}`,
    ]
  }
  if (config.id === "rgr330") {
    const dr = sumField(rows, "dr_amt")
    const cr = sumField(rows, "cr_amt")
    return [
      `รวมสาขา ${sec.branchCode} (${sec.branchName})`,
      `เดบิต: ${fmtMoney(dr)}`,
      `เครดิต: ${fmtMoney(cr)}`,
      `คงเหลือสุทธิ: ${fmtMoney(dr - cr)} บาท`,
    ]
  }
  if (config.id === "rgr340") {
    return [
      `รวมสาขา ${sec.branchCode} (${sec.branchName}) — ${rows.length.toLocaleString("th-TH")} คัน`,
      `ค่าจดทะเบียน: ${fmtMoney(sumField(rows, "receipt_amt"))}`,
      `อื่นๆ: ${fmtMoney(sumField(rows, "other_amt"))}`,
      `รวมเงิน: ${fmtMoney(sumField(rows, "total_amt"))} บาท`,
    ]
  }
  return []
}

export function buildCompanyFooterParts(
  config: RegReportConfig,
  mode: string,
  companyCode: string,
  allItems: Record<string, unknown>[]
): string[] {
  const rows = companyCode
    ? allItems.filter((r) => String(r.company_code || "") === companyCode)
    : allItems
  if (rows.length === 0) return []
  const prefix = companyCode ? `รวมบริษัท ${companyCode}` : "รวมทั้งบริษัท"
  if (config.id === "rgr310" && mode === "2") {
    const balU = rows.reduce((a, r) => a + (r.is_last_in_group ? Number(r.bal_units) || 0 : 0), 0)
    const balA = rows.reduce((a, r) => a + (r.is_last_in_group ? Number(r.bal_amt) || 0 : 0), 0)
    return [prefix, `คงเหลือ: ${balU.toLocaleString("th-TH")} คัน`, `จำนวนเงิน: ${fmtMoney(balA)} บาท`]
  }
  if (config.id === "rgr330") {
    const dr = sumField(rows, "dr_amt")
    const cr = sumField(rows, "cr_amt")
    return [prefix, `เดบิต: ${fmtMoney(dr)}`, `เครดิต: ${fmtMoney(cr)}`, `คงเหลือสุทธิ: ${fmtMoney(dr - cr)} บาท`]
  }
  if (config.id === "rgr340") {
    return [
      `${prefix} — ${rows.length.toLocaleString("th-TH")} คัน`,
      `ค่าจดทะเบียน: ${fmtMoney(sumField(rows, "receipt_amt"))}`,
      `อื่นๆ: ${fmtMoney(sumField(rows, "other_amt"))}`,
      `รวมเงินทั้งสิ้น: ${fmtMoney(sumField(rows, "total_amt"))} บาท`,
    ]
  }
  return []
}
