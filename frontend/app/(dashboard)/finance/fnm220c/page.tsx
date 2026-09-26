"use client"

import { FnReportView, FnReportColumn } from "../components/FnReportView"

const COLUMNS: FnReportColumn[] = [
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชี", key: "account_name" },
  { header: "งบทดลองเดิม (Dr)", key: "unadjusted_dr", width: "130px", align: "right", format: "currency" },
  { header: "งบทดลองเดิม (Cr)", key: "unadjusted_cr", width: "130px", align: "right", format: "currency" },
  { header: "ปรับปรุง (Dr)", key: "adjustment_dr", width: "110px", align: "right", format: "currency" },
  { header: "ปรับปรุง (Cr)", key: "adjustment_cr", width: "110px", align: "right", format: "currency" },
  { header: "งบทดลองหลังปรับ (Dr)", key: "adjusted_dr", width: "130px", align: "right", format: "currency" },
  { header: "งบทดลองหลังปรับ (Cr)", key: "adjusted_cr", width: "130px", align: "right", format: "currency" },
]

export default function FNM220CPage() {
  return (
    <FnReportView
      programCode="FNM220C"
      programTitle="ปรับปรุงแก้ไขตัวเลขบนกระดาษทำการ (Maintain & Adjust Financial Working Papers)"
      as400Source="ISZLIB/GLSRC (FNM220 / GSKTMM)"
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
