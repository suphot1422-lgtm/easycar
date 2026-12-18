"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup } from "../components/FnReportView"

const HEADER_GROUPS: FnHeaderGroup[] = [
  { label: "", colSpan: 3 },
  { label: "เดือนปัจจุบันเทียบเดือนก่อน", colSpan: 4, align: "center" },
  { label: "สะสมปีนี้เทียบปีก่อน", colSpan: 4, align: "center" },
]

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "60px", align: "center" },
  { header: "รายการ", key: "account_name" },
  { header: "อ้างอิง", key: "ref_line", width: "60px", align: "center", format: "ref" },
  { header: "เดือนนี้", key: "catfm4", width: "120px", align: "right", format: "currency" },
  { header: "เดือนก่อน", key: "latfm4", width: "120px", align: "right", format: "currency" },
  { header: "ผลต่าง", key: "cvafm4", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "cpcfm4", width: "80px", align: "right", format: "percent" },
  { header: "สะสมปีนี้", key: "yatfm4", width: "120px", align: "right", format: "currency" },
  { header: "สะสมปีก่อน", key: "lyafm4", width: "120px", align: "right", format: "currency" },
  { header: "ผลต่าง", key: "yvafm4", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "ypcfm4", width: "80px", align: "right", format: "percent" },
]

export default function FNR340CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: เปรียบเทียบเดือนนี้กับเดือนก่อน และสะสมปีนี้กับปีก่อน"
      endpoint="/api/v1/finance/reports/statement?layout=04"
      headerGroups={HEADER_GROUPS}
      columns={COLUMNS}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
