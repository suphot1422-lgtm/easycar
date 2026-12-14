"use client"

import { ServiceReportPage } from "../_shared/ServiceReportPage"
import { ReportColDef } from "../_shared/ServiceReportPrintModal"
import { fmtMoney } from "../_shared/service-utils"

const SELECTS = [
  { value: "ALL", label: "ทั้งหมด" },
  { value: "1", label: "1 — เงินสด" },
  { value: "2", label: "2 — เงินเชื่อ" },
]

function getColumns(): ReportColDef[] {
  return [
    { key: "sale_type_label", header: "ประเภท", align: "center" },
    { key: "invoice_no", header: "เลขที่ใบแจ้งหนี้", format: "mono" },
    { key: "doc_date", header: "วันที่", align: "center", format: "mono" },
    { key: "customer_name", header: "ชื่อลูกค้า" },
    { key: "repair_no", header: "เลขที่ใบสั่งซ่อม", format: "mono" },
    { key: "ref_doc_no", header: "เลขที่อ้างอิง", format: "mono" },
    { key: "parts_cost", header: "ต้นทุนอะไหล่", align: "right", format: "money" },
    { key: "acc_cost", header: "ต้นทุนวัสดุ/ตกแต่ง", align: "right", format: "money" },
    { key: "total_cost", header: "ต้นทุนรวม", align: "right", format: "money" },
  ]
}

function getSummary(s: Record<string, unknown>) {
  return [
    { label: "จำนวนรายการ", value: `${Number(s.total_records || 0).toLocaleString("th-TH")} รายการ` },
    { label: "ต้นทุนอะไหล่รวม", value: `${fmtMoney(s.total_parts_cost)} บาท` },
    { label: "ต้นทุนวัสดุรวม", value: `${fmtMoney(s.total_acc_cost)} บาท` },
    { label: "ต้นทุนรวมสุทธิ", value: `${fmtMoney(s.total_cost)} บาท` },
  ]
}

export default function MRR230Page() {
  return (
    <ServiceReportPage
      prog="mrr230"
      title="รายงานต้นทุนค่าบริการประจำเดือน"
      selectOptions={SELECTS}
      getColumns={getColumns}
      getSummaryItems={getSummary}
    />
  )
}
