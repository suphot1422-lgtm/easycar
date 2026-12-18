"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup } from "../components/FnReportView"

const HEADER_GROUPS: FnHeaderGroup[] = [
  { label: "", colSpan: 3 },
  { label: "เดือนนี้ (ปีนี้)", colSpan: 4, align: "center" },
  { label: "เดือนเดียวกัน (ปีที่แล้ว)", colSpan: 2, align: "center" },
  { label: "ผลต่างงบประมาณ", colSpan: 2, align: "center" },
  { label: "ผลต่างปีที่แล้ว", colSpan: 2, align: "center" },
]

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "55px", align: "center" },
  { header: "รายการ", key: "account_name" },
  { header: "อ้างอิง", key: "ref_line", width: "55px", align: "center", format: "ref" },
  { header: "จริง", key: "catfm9", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "cpcfm9", width: "70px", align: "right", format: "percent" },
  { header: "งบประมาณ", key: "cbgfm9", width: "115px", align: "right", format: "currency" },
  { header: "% งบ", key: "cpbfm9", width: "70px", align: "right", format: "percent" },
  { header: "จริง", key: "clpfm9", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "clcfm9", width: "70px", align: "right", format: "percent" },
  { header: "ผลต่าง", key: "vbgfm9", width: "110px", align: "right", format: "currency" },
  { header: "%", key: "vpbfm9", width: "70px", align: "right", format: "percent" },
  { header: "ผลต่าง", key: "varfm9", width: "110px", align: "right", format: "currency" },
  { header: "%", key: "pvrfm9", width: "70px", align: "right", format: "percent" },
]

export default function FNR390CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: เดือนปัจจุบันเทียบงบประมาณและปีที่แล้ว"
      endpoint="/api/v1/finance/reports/statement?layout=09"
      headerGroups={HEADER_GROUPS}
      columns={COLUMNS}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
