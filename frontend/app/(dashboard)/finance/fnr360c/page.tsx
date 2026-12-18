"use client"

import { FnReportView, FnReportColumn, FnHeaderGroup } from "../components/FnReportView"

function resolveLayout06(_reportType: string, colHeaders: string[]): {
  columns: FnReportColumn[]
  headerGroups: FnHeaderGroup[]
} {
  const getHeader = (idx: number) => {
    const label = colHeaders[idx]?.trim()
    return label || `กลุ่มข้อมูล ${idx + 1}`
  }

  return {
    headerGroups: [
      { label: "", colSpan: 3 },
      { label: getHeader(0), colSpan: 2, align: "center" },
      { label: getHeader(1), colSpan: 2, align: "center" },
      { label: getHeader(2), colSpan: 2, align: "center" },
      { label: getHeader(3), colSpan: 2, align: "center" },
      { label: getHeader(4), colSpan: 2, align: "center" },
    ],
    columns: [
      { header: "บรรทัด", key: "line_no", width: "55px", align: "center" },
      { header: "รายการ", key: "account_name" },
      { header: "อ้างอิง", key: "ref_line", width: "55px", align: "center", format: "ref" },
      { header: "%", key: "cp1fm6", width: "75px", align: "right", format: "percent" },
      { header: "จำนวนเงิน", key: "ca1fm6", width: "120px", align: "right", format: "currency" },
      { header: "%", key: "cp2fm6", width: "75px", align: "right", format: "percent" },
      { header: "จำนวนเงิน", key: "ca2fm6", width: "120px", align: "right", format: "currency" },
      { header: "%", key: "cp3fm6", width: "75px", align: "right", format: "percent" },
      { header: "จำนวนเงิน", key: "ca3fm6", width: "120px", align: "right", format: "currency" },
      { header: "%", key: "cp4fm6", width: "75px", align: "right", format: "percent" },
      { header: "จำนวนเงิน", key: "ca4fm6", width: "120px", align: "right", format: "currency" },
      { header: "%", key: "cp5fm6", width: "75px", align: "right", format: "percent" },
      { header: "จำนวนเงิน", key: "ca5fm6", width: "120px", align: "right", format: "currency" },
    ],
  }
}

export default function FNR360CPage() {
  return (
    <FnReportView
      programTitle="รายงานงบการเงิน: เปรียบเทียบ 5 กลุ่มข้อมูลพร้อมสัดส่วนร้อยละ"
      endpoint="/api/v1/finance/reports/statement?layout=06"
      resolveColumns={resolveLayout06}
      sortKey="line_no"
      widePrint={true}
    />
  )
}
