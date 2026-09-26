"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "สะสมจริง", key: "ytd_amount", width: "140px", align: "right", format: "currency" },
  { header: "% สะสม", key: "ytd_budget_pct", width: "90px", align: "right", format: "percent" },
  { header: "สะสม-ต้นงวด", key: "last_month_amount", width: "140px", align: "right", format: "currency" },
  { header: "% ต้นงวด", key: "percent_change", width: "90px", align: "right", format: "percent" },
  { header: "สะสมปีก่อน", key: "ytd_budget", width: "140px", align: "right", format: "currency" },
  { header: "ผลต่างปีก่อน %", key: "cur_budget_pct", width: "100px", align: "right", format: "percent" },
]

export default function FNR370CPage() {
  return (
    <FnReportView
      programCode="FNR370C"
      programTitle="งบการเงิน: สะสม,%,สะสม-ต้นงวด,%,สะสมปีที่แล้ว,%,ผลต่างปีที่แล้ว%,ผลต่างต้นงวด% (Layout 07)"
      as400Source="ISZLIB/GLSRC (FNR370)"
      endpoint="/api/v1/finance/reports/statement?layout=07"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="ytd_amount"
      sortKey="line_no"
    />
  )
}
