"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "เดือนปัจจุบัน", key: "cur_month_amount", width: "140px", align: "right", format: "currency" },
  { header: "เดือนที่แล้ว", key: "last_month_amount", width: "140px", align: "right", format: "currency" },
  { header: "ผลต่าง", key: "variance", width: "130px", align: "right", format: "currency" },
  { header: "% ผลต่าง", key: "percent_change", width: "100px", align: "right", format: "percent" },
]

export default function FNR310CPage() {
  return (
    <FnReportView
      programCode="FNR310C"
      programTitle="งบการเงิน: ระหว่างเดือนปัจจุบัน.....เดือนที่แล้ว (Layout 01)"
      as400Source="ISZLIB/GLSRC (FNR310)"
      endpoint="/api/v1/finance/reports/statement?layout=01"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="cur_month_amount"
      sortKey="line_no"
    />
  )
}
