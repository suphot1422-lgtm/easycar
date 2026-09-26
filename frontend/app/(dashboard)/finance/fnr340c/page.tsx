"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "เดือนปัจจุบัน 1", key: "cur_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "เดือนปัจจุบัน 2", key: "last_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "ผลต่างเดือน", key: "variance", width: "120px", align: "right", format: "currency" },
  { header: "% เดือน", key: "percent_change", width: "90px", align: "right", format: "percent" },
  { header: "สะสม 1", key: "ytd_amount", width: "130px", align: "right", format: "currency" },
  { header: "สะสม 2", key: "ytd_budget", width: "130px", align: "right", format: "currency" },
  { header: "ผลต่างสะสม", key: "ytd_budget_var", width: "120px", align: "right", format: "currency" },
  { header: "% สะสม", key: "ytd_budget_pct", width: "90px", align: "right", format: "percent" },
]

export default function FNR340CPage() {
  return (
    <FnReportView
      programCode="FNR340C"
      programTitle="งบการเงิน: เดือนปัจจุบัน1,2,ผลต่าง,%...สะสมทั้งปี1,2,ผลต่าง,% (Layout 04)"
      as400Source="ISZLIB/GLSRC (FNR340)"
      endpoint="/api/v1/finance/reports/statement?layout=04"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="cur_month_amount"
      sortKey="line_no"
    />
  )
}
