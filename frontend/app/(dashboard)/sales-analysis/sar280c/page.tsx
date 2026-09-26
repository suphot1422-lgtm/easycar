"use client"

import {
  SalReportView,
  SalReportColumn,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสสินค้า", key: "product_code", width: "95px", align: "center" },
  { header: "ชื่อสินค้า", key: "product_name" },
  { header: "ม.ค.", key: "m01", width: "100px", align: "right", format: "currency" },
  { header: "ก.พ.", key: "m02", width: "100px", align: "right", format: "currency" },
  { header: "มี.ค.", key: "m03", width: "100px", align: "right", format: "currency" },
  { header: "เม.ย.", key: "m04", width: "85px", align: "right", format: "currency" },
  { header: "พ.ค.", key: "m05", width: "100px", align: "right", format: "currency" },
  { header: "มิ.ย.", key: "m06", width: "85px", align: "right", format: "currency" },
  { header: "รวม (คัน)", key: "ytd_qty", width: "80px", align: "center", format: "number" },
  { header: "ยอดขายสะสมทั้งปี", key: "ytd_amount", width: "150px", align: "right", format: "currency" },
]

export default function SAR280CPage() {
  return (
    <SalReportView
      programCode="SAR280C"
      programTitle="รายงานยอดขายสินค้า 12 เดือน ภายใต้รหัสสินค้า"
      as400Source="ISZLIB/SALSRC/SAR280"
      endpoint="/api/v1/sal/reports/12-months"
      columns={COLUMNS}
      amountKey="ytd_amount"
      sortKey="product_code"
    />
  )
}
