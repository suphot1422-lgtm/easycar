"use client"

import {
  SalReportView,
  SalReportColumn,
  SalSortTab,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสสินค้า/รุ่น", key: "product_code", width: "110px", align: "center" },
  { header: "ชื่อสินค้า", key: "product_name" },
  { header: "เป้าหมาย (คัน)", key: "target_qty", width: "105px", align: "center", format: "number" },
  { header: "ขายได้จริง (คัน)", key: "actual_qty", width: "110px", align: "center", format: "number" },
  { header: "เป้าหมายยอดเงิน", key: "target_amount", width: "150px", align: "right", format: "currency" },
  { header: "ยอดขายจริง", key: "actual_amount", width: "150px", align: "right", format: "currency" },
  { header: "ผลต่าง (+/-)", key: "diff_amount", width: "140px", align: "right", format: "currency" },
  { header: "% บรรลุเป้า", key: "achievement_pct", width: "115px", align: "center", format: "status" },
]

const SORT_TABS: SalSortTab[] = [
  { id: "product", label: "เรียงตามรหัสสินค้า" },
  { id: "customer_product", label: "เรียงตามลูกค้าและรหัสสินค้า" },
]

export default function SAR260CPage() {
  return (
    <SalReportView
      programCode="SAR260C"
      programTitle="รายงานยอดขายสินค้าต่อเดือน/ปี เทียบกับเป้าหมาย"
      as400Source="ISZLIB/SALSRC/SAR260"
      endpoint="/api/v1/sal/reports/vs-targets"
      columns={COLUMNS}
      sortTabs={SORT_TABS}
      defaultSortTab="product"
      amountKey="actual_amount"
      sortKey="product_code"
    />
  )
}
