"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "รหัสบัญชี", key: "account_code", width: "125px" },
  { header: "ชื่อบัญชี", key: "account_name" },
  { header: "งบทดลอง (Dr)", key: "adjusted_dr", width: "125px", align: "right", format: "currency" },
  { header: "งบทดลอง (Cr)", key: "adjusted_cr", width: "125px", align: "right", format: "currency" },
  { header: "กำไรขาดทุน (Dr)", key: "income_dr", width: "120px", align: "right", format: "currency" },
  { header: "กำไรขาดทุน (Cr)", key: "income_cr", width: "120px", align: "right", format: "currency" },
  { header: "งบดุล (Dr)", key: "balance_dr", width: "125px", align: "right", format: "currency" },
  { header: "งบดุล (Cr)", key: "balance_cr", width: "125px", align: "right", format: "currency" },
]

export default function FNR220CPage() {
  return (
    <FnReportView
      programCode="FNR220C"
      programTitle="รายงานงบทดลองภายหลังปรับปรุง (Report 8-Column Trial Balance & Working Paper)"
      as400Source="ISZLIB/GLSRC (FNR220 / FNR220P)"
      endpoint="/api/v1/finance/working-paper"
      columns={COLUMNS}
      showReportSelector={false}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="adjusted_dr"
      sortKey="account_code"
    />
  )
}
