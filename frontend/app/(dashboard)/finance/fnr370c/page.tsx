"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup, FnReportTypeOption } from "../components/FnReportView"

const REPORT_TYPE_OPTIONS: FnReportTypeOption[] = [
  { value: "", label: "ทั้งหมด" },
  { value: "1", label: "1 — สะสมเทียบต้นงวด" },
  { value: "2", label: "2 — สะสมเทียบเดือนก่อน" },
  { value: "3", label: "3 — ครบ 5 กลุ่ม" },
]

function resolveLayout07(reportType: string): {
  columns: FnReportColumn[]
  headerGroups: FnHeaderGroup[]
} {
  if (reportType === "1") {
    return {
      headerGroups: [
        { label: "", colSpan: 3 },
        { label: "สะสมปัจจุบัน", colSpan: 2, align: "center" },
        { label: "สะสมต้นงวด", colSpan: 2, align: "center" },
        { label: "ผลต่างเทียบต้นงวด", colSpan: 2, align: "center" },
      ],
      columns: [
        { header: "บรรทัด", key: "line_no", width: "60px", align: "center" },
        { header: "รายการ", key: "account_name" },
        { header: "อ้างอิง", key: "ref_line", width: "60px", align: "center", format: "ref" },
        { header: "จำนวนเงิน", key: "yatfm7", width: "130px", align: "right", format: "currency" },
        { header: "%", key: "ypcfm7", width: "80px", align: "right", format: "percent" },
        { header: "จำนวนเงิน", key: "ybffm7", width: "130px", align: "right", format: "currency" },
        { header: "%", key: "ypbfm7", width: "80px", align: "right", format: "percent" },
        { header: "ผลต่าง", key: "vbgfm7", width: "130px", align: "right", format: "currency" },
        { header: "%", key: "vpbfm7", width: "80px", align: "right", format: "percent" },
      ],
    }
  }
  if (reportType === "2") {
    return {
      headerGroups: [
        { label: "", colSpan: 3 },
        { label: "สะสมปัจจุบัน", colSpan: 2, align: "center" },
        { label: "สะสมเดือนก่อน", colSpan: 2, align: "center" },
        { label: "ผลต่างเทียบเดือนก่อน", colSpan: 2, align: "center" },
      ],
      columns: [
        { header: "บรรทัด", key: "line_no", width: "60px", align: "center" },
        { header: "รายการ", key: "account_name" },
        { header: "อ้างอิง", key: "ref_line", width: "60px", align: "center", format: "ref" },
        { header: "จำนวนเงิน", key: "yatfm7", width: "130px", align: "right", format: "currency" },
        { header: "%", key: "ypcfm7", width: "80px", align: "right", format: "percent" },
        { header: "จำนวนเงิน", key: "ylpfm7", width: "130px", align: "right", format: "currency" },
        { header: "%", key: "ylcfm7", width: "80px", align: "right", format: "percent" },
        { header: "ผลต่าง", key: "varfm7", width: "130px", align: "right", format: "currency" },
        { header: "%", key: "pvrfm7", width: "80px", align: "right", format: "percent" },
      ],
    }
  }
  return {
    headerGroups: [
      { label: "", colSpan: 3 },
      { label: "สะสมปัจจุบัน", colSpan: 2, align: "center" },
      { label: "สะสมเดือนก่อน", colSpan: 2, align: "center" },
      { label: "สะสมต้นงวด", colSpan: 2, align: "center" },
      { label: "ผลต่างเดือนก่อน", colSpan: 2, align: "center" },
      { label: "ผลต่างต้นงวด", colSpan: 2, align: "center" },
    ],
    columns: [
      { header: "บรรทัด", key: "line_no", width: "55px", align: "center" },
      { header: "รายการ", key: "account_name" },
      { header: "อ้างอิง", key: "ref_line", width: "55px", align: "center", format: "ref" },
      { header: "จำนวนเงิน", key: "yatfm7", width: "115px", align: "right", format: "currency" },
      { header: "%", key: "ypcfm7", width: "70px", align: "right", format: "percent" },
      { header: "จำนวนเงิน", key: "ylpfm7", width: "115px", align: "right", format: "currency" },
      { header: "%", key: "ylcfm7", width: "70px", align: "right", format: "percent" },
      { header: "จำนวนเงิน", key: "ybffm7", width: "115px", align: "right", format: "currency" },
      { header: "%", key: "ypbfm7", width: "70px", align: "right", format: "percent" },
      { header: "ผลต่าง", key: "varfm7", width: "110px", align: "right", format: "currency" },
      { header: "%", key: "pvrfm7", width: "70px", align: "right", format: "percent" },
      { header: "ผลต่าง", key: "vbgfm7", width: "110px", align: "right", format: "currency" },
      { header: "%", key: "vpbfm7", width: "70px", align: "right", format: "percent" },
    ],
  }
}

export default function FNR370CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: ยอดสะสมเทียบต้นงวด-เดือนก่อน และผลต่าง"
      endpoint="/api/v1/finance/reports/statement?layout=07"
      reportTypeOptions={REPORT_TYPE_OPTIONS}
      defaultReportType=""
      resolveColumns={(rt) => resolveLayout07(rt)}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
