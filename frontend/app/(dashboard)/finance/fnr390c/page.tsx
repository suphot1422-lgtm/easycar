"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "เดือนปัจจุบัน", key: "cur_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "งบประมาณ %", key: "cur_budget_pct", width: "95px", align: "right", format: "percent" },
  { header: "ปีก่อน %", key: "percent_change", width: "90px", align: "right", format: "percent" },
  { header: "ผลต่างงบ %", key: "cur_budget_pct", width: "95px", align: "right", format: "percent" },
  { header: "ผลต่างปีก่อน %", key: "percent_change", width: "100px", align: "right", format: "percent" },
]

export default function FNR390CPage() {
  return (
    <FnReportView
      programCode="FNR390C"
      programTitle="งบการเงิน: เดือนปัจจุบัน,งบประมาณ%,ปีที่แล้ว%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% (Layout 09)"
      as400Source="ISZLIB/GLSRC (FNR390)"
      endpoint="/api/v1/finance/reports/statement?layout=09"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="cur_month_amount"
      sortKey="line_no"
    />
  )
}
