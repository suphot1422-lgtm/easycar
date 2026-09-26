"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "งบประมาณ", key: "cur_budget", width: "130px", align: "right", format: "currency" },
  { header: "% งบ", key: "cur_budget_pct", width: "80px", align: "right", format: "percent" },
  { header: "จริงเดือนนี้", key: "cur_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "% จริง", key: "percent_change", width: "80px", align: "right", format: "percent" },
  { header: "ผลต่างเดือน", key: "cur_budget_var", width: "120px", align: "right", format: "currency" },
  { header: "งบสะสม", key: "ytd_budget", width: "130px", align: "right", format: "currency" },
  { header: "% งบปี", key: "ytd_budget_pct", width: "80px", align: "right", format: "percent" },
  { header: "จริงสะสม", key: "ytd_amount", width: "130px", align: "right", format: "currency" },
  { header: "ผลต่างสะสม", key: "ytd_budget_var", width: "120px", align: "right", format: "currency" },
]

export default function FNR350CPage() {
  return (
    <FnReportView
      programCode="FNR350C"
      programTitle="งบการเงิน: เดือนปัจจุบัน-งบประมาณ,%,เดือนปัจจุบัน,%....สะสมทั้งปี-งบประมาณ,%,ปีปัจจุบัน,% (Layout 05)"
      as400Source="ISZLIB/GLSRC (FNR350)"
      endpoint="/api/v1/finance/reports/statement?layout=05"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="cur_month_amount"
      sortKey="line_no"
    />
  )
}
