"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี / รายการ", key: "account_name" },
  { header: "จำนวนเงิน 1 (เดือนนี้)", key: "amt1", width: "130px", align: "right", format: "currency" },
  { header: "จำนวนเงิน 2 (เดือนก่อน)", key: "amt2", width: "130px", align: "right", format: "currency" },
  { header: "จำนวนเงิน 3 (งบประมาณ)", key: "amt3", width: "130px", align: "right", format: "currency" },
  { header: "จำนวนเงิน 4 (สะสมปี)", key: "amt4", width: "130px", align: "right", format: "currency" },
  { header: "จำนวนเงิน 5 (งบสะสม)", key: "amt5", width: "130px", align: "right", format: "currency" },
]

export default function FNR360CPage() {
  return (
    <FnReportView
      programCode="FNR360C"
      programTitle="งบการเงิน: %จำนวนเงิน1,%จำนวนเงิน2,%จำนวนเงิน3,%จำนวนเงิน4,%จำนวนเงิน5 (Layout 06)"
      as400Source="ISZLIB/GLSRC (FNR360)"
      endpoint="/api/v1/finance/reports/statement?layout=06"
      columns={COLUMNS}
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="amt1"
      sortKey="line_no"
    />
  )
}
