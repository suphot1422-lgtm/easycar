"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "สะสมจริง", key: "ytd_amount", width: "130px", align: "right", format: "currency" },
  { header: "% จริง", key: "percent_change", width: "80px", align: "right", format: "percent" },
  { header: "งบประมาณ", key: "ytd_budget", width: "130px", align: "right", format: "currency" },
  { header: "% งบ", key: "ytd_budget_pct", width: "80px", align: "right", format: "percent" },
  { header: "ปีที่แล้ว", key: "last_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "% ปีก่อน", key: "cur_budget_pct", width: "80px", align: "right", format: "percent" },
  { header: "ผลต่างงบ %", key: "ytd_budget_pct", width: "90px", align: "right", format: "percent" },
  { header: "ผลต่างปีก่อน %", key: "percent_change", width: "95px", align: "right", format: "percent" },
]

export default function FNR380CPage() {
  return (
    <FnReportView
      programCode="FNR380C"
      programTitle="งบการเงิน: สะสม%,งบประมาณ%,ปีที่แล้ว,%,ผลต่างงบประมาณ%,ผลต่างปีที่แล้ว% (Layout 08)"
      as400Source="ISZLIB/GLSRC (FNR380)"
      endpoint="/api/v1/finance/reports/statement?layout=08"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="ytd_amount"
      sortKey="line_no"
    />
  )
}
