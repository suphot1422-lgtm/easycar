"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup } from "../components/FnReportView"

const HEADER_GROUPS: FnHeaderGroup[] = [
  { label: "", colSpan: 3 },
  { label: "เดือนปัจจุบัน", colSpan: 4, align: "center" },
  { label: "สะสมทั้งปี", colSpan: 4, align: "center" },
]

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "60px", align: "center" },
  { header: "รายการ", key: "account_name" },
  { header: "อ้างอิง", key: "ref_line", width: "60px", align: "center", format: "ref" },
  { header: "จริง", key: "catfm2", width: "120px", align: "right", format: "currency" },
  { header: "งบประมาณ", key: "cbgfm2", width: "120px", align: "right", format: "currency" },
  { header: "ผลต่าง", key: "cvafm2", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "pcfm2", width: "80px", align: "right", format: "percent" },
  { header: "จริง", key: "yatfm2", width: "120px", align: "right", format: "currency" },
  { header: "งบประมาณ", key: "ybgfm2", width: "120px", align: "right", format: "currency" },
  { header: "ผลต่าง", key: "yvafm2", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "ypcfm2", width: "80px", align: "right", format: "percent" },
]

export default function FNR320CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: เดือนปัจจุบันและสะสมทั้งปีเทียบงบประมาณ"
      endpoint="/api/v1/finance/reports/statement?layout=02"
      headerGroups={HEADER_GROUPS}
      columns={COLUMNS}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
