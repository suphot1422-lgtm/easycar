"use client"

import { ServiceReportPage } from "../_shared/ServiceReportPage"
import { ReportColDef } from "../_shared/ServiceReportPrintModal"
import { fmtMoney } from "../_shared/service-utils"

const SELECTS = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "1", label: "1 — เจ้าหนี้อะไหล่" },
  { value: "2", label: "2 — เจ้าหนี้บริการ" },
]

function getColumns(sel: string): ReportColDef[] {
  const isParts = sel === "1"
  return [
    { key: "mirai_vendor", header: "รหัสผู้จำหน่ายต้นทาง", format: "mono" },
    { key: "obss_vendor", header: "รหัสเจ้าหนี้บัญชี", format: "mono" },
    { key: "vendor_name", header: "ชื่อผู้จำหน่าย" },
    { key: "doc_no", header: isParts ? "เลขที่ใบกำกับภาษี" : "เลขที่เอกสาร", format: "mono" },
    { key: "inv_date", header: isParts ? "วันที่ใบกำกับ" : "วันที่เอกสาร", align: "center", format: "mono" },
    { key: "ref_no", header: isParts ? "ใบกำกับอ้างอิง" : "เลขที่ใบสั่งซ่อม", format: "mono" },
    ...(isParts ? [{ key: "rec_date", header: "วันที่รับเอกสาร", align: "center" as const, format: "mono" as const }] : []),
    { key: "before_vat", header: "ก่อนภาษี", align: "right", format: "money" },
    { key: "vat_amt", header: "ภาษี", align: "right", format: "money" },
    { key: "total_amt", header: "ยอดรวมสุทธิ", align: "right", format: "money" },
  ]
}

function getSummary(s: Record<string, unknown>) {
  return [
    { label: "จำนวนรายการ", value: `${Number(s.total_records || 0).toLocaleString("th-TH")} รายการ` },
    { label: "ก่อนภาษีรวม", value: `${fmtMoney(s.total_before_vat)} บาท` },
    { label: "ภาษีรวม", value: `${fmtMoney(s.total_vat)} บาท` },
    { label: "ยอดรวมสุทธิ", value: `${fmtMoney(s.total_amount)} บาท` },
  ]
}

export default function MRR220Page() {
  return (
    <ServiceReportPage
      prog="mrr220"
      title="รายงานเจ้าหนี้ศูนย์บริการประจำเดือน"
      selectOptions={SELECTS}
      getColumns={getColumns}
      getSummaryItems={getSummary}
    />
  )
}
