"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup } from "../components/FnReportView"

const HEADER_GROUPS: FnHeaderGroup[] = [
  { label: "", colSpan: 3 },
  { label: "ยอดสะสม", colSpan: 2, align: "center" },
  { label: "ผลต่าง", colSpan: 2, align: "center" },
]

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "65px", align: "center" },
  { header: "รายการ", key: "account_name" },
  { header: "อ้างอิง", key: "ref_line", width: "65px", align: "center", format: "ref" },
  { header: "สะสมปัจจุบัน", key: "catfm1", width: "145px", align: "right", format: "currency" },
  { header: "สะสมงวดก่อน", key: "latfm1", width: "145px", align: "right", format: "currency" },
  { header: "ผลต่าง", key: "varfm1", width: "135px", align: "right", format: "currency" },
  { header: "%", key: "pcfm1", width: "90px", align: "right", format: "percent" },
]

export default function FNR310CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: เปรียบเทียบสะสมปัจจุบันและงวดก่อน"
      endpoint="/api/v1/finance/reports/statement?layout=01"
      headerGroups={HEADER_GROUPS}
      columns={COLUMNS}
      sortKey="line_no"
      widePrint={false}
    />
  )
}
