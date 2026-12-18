"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup, FnReportTypeOption } from "../components/FnReportView"

const REPORT_TYPE_OPTIONS: FnReportTypeOption[] = [
  { value: "", label: "ทั้งหมด" },
  { value: "1", label: "1 — จริง + งบประมาณ" },
  { value: "2", label: "2 — จริงอย่างเดียว" },
]

function resolveLayout03(reportType: string): {
  columns: FnReportColumn[]
  headerGroups: FnHeaderGroup[]
} {
  if (reportType === "2") {
    return {
      headerGroups: [
        { label: "", colSpan: 3 },
        { label: "เดือนปัจจุบัน", colSpan: 2, align: "center" },
        { label: "สะสมทั้งปี", colSpan: 2, align: "center" },
      ],
      columns: [
        { header: "บรรทัด", key: "line_no", width: "60px", align: "center" },
        { header: "รายการ", key: "account_name" },
        { header: "อ้างอิง", key: "ref_line", width: "60px", align: "center", format: "ref" },
        { header: "จริง", key: "catfm3", width: "140px", align: "right", format: "currency" },
        { header: "% จริง", key: "cpcfm3", width: "90px", align: "right", format: "percent" },
        { header: "จริง", key: "yatfm3", width: "140px", align: "right", format: "currency" },
        { header: "% จริง", key: "ypcfm3", width: "90px", align: "right", format: "percent" },
      ],
    }
  }
  return {
    headerGroups: [
      { label: "", colSpan: 3 },
      { label: "เดือนปัจจุบัน", colSpan: 4, align: "center" },
      { label: "สะสมทั้งปี", colSpan: 4, align: "center" },
    ],
    columns: [
      { header: "บรรทัด", key: "line_no", width: "60px", align: "center" },
      { header: "รายการ", key: "account_name" },
      { header: "อ้างอิง", key: "ref_line", width: "60px", align: "center", format: "ref" },
      { header: "จริง", key: "catfm3", width: "120px", align: "right", format: "currency" },
      { header: "% จริง", key: "cpcfm3", width: "80px", align: "right", format: "percent" },
      { header: "งบประมาณ", key: "cbgfm3", width: "120px", align: "right", format: "currency" },
      { header: "% งบ", key: "cbpfm3", width: "80px", align: "right", format: "percent" },
      { header: "จริง", key: "yatfm3", width: "120px", align: "right", format: "currency" },
      { header: "% จริง", key: "ypcfm3", width: "80px", align: "right", format: "percent" },
      { header: "งบประมาณ", key: "ybgfm3", width: "120px", align: "right", format: "currency" },
      { header: "% งบ", key: "ybpfm3", width: "80px", align: "right", format: "percent" },
    ],
  }
}

export default function FNR330CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: เดือนปัจจุบันและสะสมทั้งปีพร้อมสัดส่วนร้อยละ"
      endpoint="/api/v1/finance/reports/statement?layout=03"
      reportTypeOptions={REPORT_TYPE_OPTIONS}
      defaultReportType=""
      resolveColumns={(rt) => resolveLayout03(rt)}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
