"use client"

import {
  ArReportView,
  ArReportColumn,
  ArSortTab,
} from "../components/ArReportView"

const COLUMNS: ArReportColumn[] = [
  { header: "เลขที่เช็ค", key: "cheque_no", width: "110px", align: "center" },
  { header: "อ้างอิงเช็ค", key: "cheque_ref", width: "100px", align: "center" },
  { header: "ธนาคาร", key: "bank_code", width: "90px", align: "center" },
  { header: "รหัสลูกหนี้", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกหนี้", key: "customer_name" },
  { header: "อ้างอิงใบแจ้งหนี้", key: "ref_doc_no", width: "150px", align: "center" },
  { header: "วันที่รับเช็ค", key: "received_date", width: "105px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "105px", align: "center", format: "date" },
  { header: "ยอดเงินหน้าเช็ค", key: "amount", width: "135px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "130px", align: "center", format: "badge" },
]

const SORT_TABS: ArSortTab[] = [
  { id: "cheque_no", label: "เรียงตามเลขที่เช็ค" },
  { id: "received_date", label: "เรียงตามวันที่รับ" },
  { id: "due_date", label: "เรียงตามวันครบกำหนด" },
]

export default function ARR320CPage() {
  return (
    <ArReportView
      programCode="ARR320C"
      programTitle="รายงานทะเบียนเช็ค"
      as400Source="ISZLIB/ARSRC/ARR320"
      endpoint="/api/v1/ar/reports/cheques"
      columns={COLUMNS}
      sortTabs={SORT_TABS}
      defaultSortTab="cheque_no"
      amountKey="amount"
      sortKey="cheque_no"
      filterOptions={[
        {
          label: "ธนาคาร",
          key: "bank_code",
          options: [
            { label: "ทุกธนาคาร", value: "ALL" },
            { label: "SSB", value: "SSB" },
            { label: "SCB", value: "SCB" },
            { label: "BBL", value: "BBL" },
            { label: "KBANK", value: "KBANK" },
          ],
        },
      ]}
    />
  )
}
