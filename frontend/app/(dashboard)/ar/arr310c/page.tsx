"use client"

import {
  ArReportView,
  ArReportColumn,
  ArSortTab,
} from "../components/ArReportView"

const COLUMNS: ArReportColumn[] = [
  { header: "รหัสลูกหนี้", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกหนี้", key: "customer_name" },
  { header: "แผนก", key: "dept_code", width: "80px", align: "center" },
  { header: "รหัสเอกสาร", key: "doc_code", width: "85px", align: "center" },
  { header: "เลขที่เอกสาร", key: "doc_no", width: "150px", align: "center" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "105px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "105px", align: "center", format: "date" },
  { header: "ใบสั่งขาย", key: "order_no", width: "100px", align: "center" },
  { header: "จำนวนเงิน", key: "amount", width: "130px", align: "right", format: "currency" },
  { header: "ยอดคงค้าง", key: "balance_amount", width: "135px", align: "right", format: "currency" },
  { header: "เครดิต (วัน)", key: "credit_term", width: "90px", align: "center" },
  { header: "สถานะ", key: "status", width: "120px", align: "center", format: "badge" },
]

const SORT_TABS: ArSortTab[] = [
  { id: "tax_date", label: "เรียงตามวันที่ใบกำกับภาษี" },
  { id: "due_date", label: "เรียงตามวันครบกำหนด" },
  { id: "customer", label: "เรียงตามรหัสลูกหนี้" },
]

export default function ARR310CPage() {
  return (
    <ArReportView
      programCode="ARR310C"
      programTitle="รายงานลูกหนี้คงค้าง"
      as400Source="ISZLIB/ARSRC/ARR310"
      endpoint="/api/v1/ar/reports/outstanding"
      columns={COLUMNS}
      sortTabs={SORT_TABS}
      defaultSortTab="tax_date"
      amountKey="balance_amount"
      sortKey="customer_code"
      filterOptions={[
        {
          label: "สถานะหนี้",
          key: "open_only",
          options: [
            { label: "เฉพาะหนี้คงค้าง", value: "Y" },
            { label: "ทั้งหมด", value: "N" },
          ],
        },
      ]}
    />
  )
}
