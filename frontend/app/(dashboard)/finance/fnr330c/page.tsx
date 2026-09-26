"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "เดือนปัจจุบัน", key: "cur_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "% เดือน", key: "cur_budget_pct", width: "90px", align: "right", format: "percent" },
  { header: "งบประมาณ", key: "cur_budget", width: "130px", align: "right", format: "currency" },
  { header: "% งบ", key: "cur_budget_pct", width: "90px", align: "right", format: "percent" },
  { header: "สะสมทั้งปี", key: "ytd_amount", width: "130px", align: "right", format: "currency" },
  { header: "% สะสม", key: "ytd_budget_pct", width: "90px", align: "right", format: "percent" },
  { header: "งบสะสม", key: "ytd_budget", width: "130px", align: "right", format: "currency" },
  { header: "% งบสะสม", key: "ytd_budget_pct", width: "90px", align: "right", format: "percent" },
]

export default function FNR330CPage() {
  return (
    <FnReportView
      programCode="FNR330C"
      programTitle="งบการเงิน: เดือนปัจจุบัน,%,งบประมาณ,%...สะสมทั้งปี,%,งบประมาณ,% (Layout 03)"
      as400Source="ISZLIB/GLSRC (FNR330)"
      endpoint="/api/v1/finance/reports/statement?layout=03"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="cur_month_amount"
      sortKey="line_no"
    />
  )
}
