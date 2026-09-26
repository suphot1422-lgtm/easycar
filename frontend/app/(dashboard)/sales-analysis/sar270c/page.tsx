"use client"

import {
  SalReportView,
  SalReportColumn,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "รหัสรุ่น", key: "model_code", width: "95px", align: "center" },
  { header: "ชื่อรุ่นสินค้า", key: "model_name" },
  { header: "เลขคัสซี", key: "chassis_no", width: "170px", align: "center" },
  { header: "วันที่ขาย", key: "sale_date", width: "95px", align: "center", format: "date" },
  { header: "ฝ่ายขาย", key: "salesman", width: "70px", align: "center" },
  { header: "ยอดขายสุทธิ", key: "net_sales", width: "135px", align: "right", format: "currency" },
  { header: "ราคาทุน", key: "cost", width: "135px", align: "right", format: "currency" },
  { header: "กำไรขั้นต้น", key: "gross_margin", width: "130px", align: "right", format: "currency" },
  { header: "GP %", key: "gp_pct", width: "80px", align: "center", format: "percent" },
  { header: "กำไรสุทธิ", key: "net_profit", width: "130px", align: "right", format: "currency" },
  { header: "NP %", key: "np_pct", width: "80px", align: "center", format: "percent" },
]

export default function SAR270CPage() {
  return (
    <SalReportView
      programCode="SAR270C"
      programTitle="รายงานวิเคราะห์ผลกำไรขาดทุนภายใต้รหัสสินค้า"
      as400Source="ISZLIB/SALSRC/SAR270"
      endpoint="/api/v1/sal/reports/profit-margin"
      columns={COLUMNS}
      amountKey="net_sales"
      sortKey="model_code"
    />
  )
}
