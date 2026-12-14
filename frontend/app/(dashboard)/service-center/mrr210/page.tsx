"use client"

import { ServiceReportPage } from "../_shared/ServiceReportPage"
import { ReportColDef } from "../_shared/ServiceReportPrintModal"
import { fmtMoney } from "../_shared/service-utils"

const SELECTS = [
  { value: "1", label: "1 — รับเงินสด (อะไหล่)" },
  { value: "2", label: "2 — รับเงินสด (บริการ)" },
  { value: "3", label: "3 — ขายเชื่อ (อะไหล่)" },
  { value: "4", label: "4 — ขายเชื่อ (บริการ)" },
]

function getColumns(sel: string): ReportColDef[] {
  const isParts = sel === "1" || sel === "3"
  const isCredit = sel === "3" || sel === "4"
  return [
    ...(isCredit ? [{ key: "obss_cust", header: "รหัสลูกหนี้บัญชี", format: "mono" as const }] : []),
    { key: "doc_no", header: "เลขที่ใบเสร็จ", format: "mono" },
    { key: "doc_date", header: "วันที่", align: "center", format: "mono" },
    { key: "cust_code", header: "รหัสลูกค้า", format: "mono" },
    { key: "cust_name", header: "ชื่อลูกค้า" },
    { key: "ref_inv", header: "เลขที่ใบกำกับอ้างอิง", format: "mono" },
    { key: "before_vat", header: "ก่อนภาษี", align: "right", format: "money" },
    { key: "vat_amt", header: "ภาษี", align: "right", format: "money" },
    { key: "total_amt", header: "ยอดรวม", align: "right", format: "money" },
    ...(isParts
      ? [{ key: "cost_amt", header: "ต้นทุนอะไหล่", align: "right" as const, format: "money" as const }]
      : [
          { key: "parts_amt", header: "ค่าอะไหล่", align: "right" as const, format: "money" as const },
          { key: "acc_amt", header: "ค่าวัสดุตกแต่ง", align: "right" as const, format: "money" as const },
        ]),
  ]
}

function getSummary(s: Record<string, unknown>, sel: string) {
  const isParts = sel === "1" || sel === "3"
  return [
    { label: "จำนวนรายการ", value: `${Number(s.total_records || 0).toLocaleString("th-TH")} รายการ` },
    { label: "ก่อนภาษีรวม", value: `${fmtMoney(s.total_before_vat)} บาท` },
    { label: "ภาษีรวม", value: `${fmtMoney(s.total_vat)} บาท` },
    { label: "ยอดรวมสุทธิ", value: `${fmtMoney(s.total_amount)} บาท` },
    ...(isParts
      ? [{ label: "ต้นทุนอะไหล่รวม", value: `${fmtMoney(s.total_cost)} บาท` }]
      : [
          { label: "ค่าอะไหล่รวม", value: `${fmtMoney(s.total_parts)} บาท` },
          { label: "ค่าวัสดุตกแต่งรวม", value: `${fmtMoney(s.total_acc)} บาท` },
        ]),
  ]
}

export default function MRR210Page() {
  return (
    <ServiceReportPage
      prog="mrr210"
      title="รายงานรับเงินศูนย์บริการประจำวัน"
      selectOptions={SELECTS}
      getColumns={getColumns}
      getSummaryItems={getSummary}
    />
  )
}
