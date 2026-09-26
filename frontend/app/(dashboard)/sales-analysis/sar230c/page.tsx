"use client"

import {
  SalReportView,
  SalReportColumn,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสสินค้า", key: "product_code", width: "110px", align: "center" },
  { header: "ชื่อสินค้า/รุ่น", key: "product_name" },
  { header: "จำนวนที่ขาย (คัน)", key: "unit_count", width: "120px", align: "center", format: "number" },
  { header: "ราคาเฉลี่ยต่อหน่วย", key: "avg_price", width: "140px", align: "right", format: "currency" },
  { header: "ยอดขายเดือนนี้ (M.T.D.)", key: "mtd_amount", width: "160px", align: "right", format: "currency" },
  { header: "ยอดขายสะสมทั้งปี (Y.T.D.)", key: "ytd_amount", width: "170px", align: "right", format: "currency" },
  { header: "สัดส่วน (%)", key: "contribution_pct", width: "100px", align: "center", format: "percent" },
]

export default function SAR230CPage() {
  return (
    <SalReportView
      programCode="SAR230C"
      programTitle="รายงานยอดขายสินค้าต่อเดือน/ปี ตามรหัสสินค้า"
      as400Source="ISZLIB/SALSRC/SAR230"
      endpoint="/api/v1/sal/reports/by-product"
      columns={COLUMNS}
      amountKey="ytd_amount"
      sortKey="product_code"
    />
  )
}
