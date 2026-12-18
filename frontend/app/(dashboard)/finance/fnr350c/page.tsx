"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup } from "../components/FnReportView"

const HEADER_GROUPS: FnHeaderGroup[] = [
  { label: "", colSpan: 3 },
  { label: "เดือนปัจจุบัน", colSpan: 6, align: "center" },
  { label: "สะสมทั้งปี", colSpan: 6, align: "center" },
]

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "55px", align: "center" },
  { header: "รายการ", key: "account_name" },
  { header: "อ้างอิง", key: "ref_line", width: "55px", align: "center", format: "ref" },
  { header: "งบประมาณ", key: "cbgfm5", width: "110px", align: "right", format: "currency" },
  { header: "% งบ", key: "cbpfm5", width: "70px", align: "right", format: "percent" },
  { header: "จริง", key: "catfm5", width: "110px", align: "right", format: "currency" },
  { header: "% จริง", key: "capfm5", width: "70px", align: "right", format: "percent" },
  { header: "ผลต่าง", key: "cvafm5", width: "105px", align: "right", format: "currency" },
  { header: "% ผลต่าง", key: "cpcfm5", width: "75px", align: "right", format: "percent" },
  { header: "งบประมาณ", key: "ybgfm5", width: "110px", align: "right", format: "currency" },
  { header: "% งบ", key: "ybpfm5", width: "70px", align: "right", format: "percent" },
  { header: "จริง", key: "yatfm5", width: "110px", align: "right", format: "currency" },
  { header: "% จริง", key: "yapfm5", width: "70px", align: "right", format: "percent" },
  { header: "ผลต่าง", key: "yvafm5", width: "105px", align: "right", format: "currency" },
  { header: "% ผลต่าง", key: "ypcfm5", width: "75px", align: "right", format: "percent" },
]

export default function FNR350CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: งบประมาณ-จริง-ผลต่าง พร้อมสัดส่วนร้อยละ"
      endpoint="/api/v1/finance/reports/statement?layout=05"
      headerGroups={HEADER_GROUPS}
      columns={COLUMNS}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
