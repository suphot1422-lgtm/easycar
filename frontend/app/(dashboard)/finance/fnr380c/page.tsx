"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup } from "../components/FnReportView"

const HEADER_GROUPS: FnHeaderGroup[] = [
  { label: "", colSpan: 3 },
  { label: "สะสมปีนี้", colSpan: 4, align: "center" },
  { label: "สะสมปีที่แล้ว", colSpan: 2, align: "center" },
  { label: "ผลต่างงบประมาณ", colSpan: 2, align: "center" },
  { label: "ผลต่างปีที่แล้ว", colSpan: 2, align: "center" },
]

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "55px", align: "center" },
  { header: "รายการ", key: "account_name" },
  { header: "อ้างอิง", key: "ref_line", width: "55px", align: "center", format: "ref" },
  { header: "จริง", key: "yatfm8", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "ypcfm8", width: "70px", align: "right", format: "percent" },
  { header: "งบประมาณ", key: "ybgfm8", width: "115px", align: "right", format: "currency" },
  { header: "% งบ", key: "ypbfm8", width: "70px", align: "right", format: "percent" },
  { header: "จริง", key: "ylpfm8", width: "115px", align: "right", format: "currency" },
  { header: "%", key: "ylcfm8", width: "70px", align: "right", format: "percent" },
  { header: "ผลต่าง", key: "vbgfm8", width: "110px", align: "right", format: "currency" },
  { header: "%", key: "vpbfm8", width: "70px", align: "right", format: "percent" },
  { header: "ผลต่าง", key: "varfm8", width: "110px", align: "right", format: "currency" },
  { header: "%", key: "pvrfm8", width: "70px", align: "right", format: "percent" },
]

export default function FNR380CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: ยอดสะสมเทียบงบประมาณและปีที่แล้ว"
      endpoint="/api/v1/finance/reports/statement?layout=08"
      headerGroups={HEADER_GROUPS}
      columns={COLUMNS}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
