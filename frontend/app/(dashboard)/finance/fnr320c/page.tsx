"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "เดือนปัจจุบัน", key: "cur_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "งบประมาณ", key: "cur_budget", width: "130px", align: "right", format: "currency" },
  { header: "ผลต่างเดือน", key: "cur_budget_var", width: "120px", align: "right", format: "currency" },
  { header: "สะสมทั้งปี", key: "ytd_amount", width: "130px", align: "right", format: "currency" },
  { header: "งบประมาณปี", key: "ytd_budget", width: "130px", align: "right", format: "currency" },
  { header: "ผลต่างทั้งปี", key: "ytd_budget_var", width: "120px", align: "right", format: "currency" },
]

export default function FNR320CPage() {
  return (
    <FnReportView
      programCode="FNR320C"
      programTitle="งบการเงิน: เดือนปัจจุบัน,งบประมาณ,ผลต่าง,%...สะสมทั้งปี,งบประมาณ,ผลต่าง,% (Layout 02)"
      as400Source="ISZLIB/GLSRC (FNR320)"
      endpoint="/api/v1/finance/reports/statement?layout=02"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="cur_month_amount"
      sortKey="line_no"
    />
  )
}
