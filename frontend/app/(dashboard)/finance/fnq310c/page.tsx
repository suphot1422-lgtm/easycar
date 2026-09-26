"use client"

import { useState } from "react"
import { FnReportView, FnReportColumn, FnSortTab } from "../components/FnReportView"

const SORT_TABS: FnSortTab[] = [
  { id: "F1", label: "F1: คำอธิบายและโครงสร้าง (Description)" },
  { id: "F2", label: "F2: สูตรคำนวณประจำเดือน (Formula 1)" },
  { id: "F3", label: "F3: สูตรคำนวณสะสมทั้งปี (Formula 2)" },
  { id: "F4", label: "F4: แยกตาม Prefix/สาขา (Prefix)" },
  { id: "F5", label: "F5: รูปแบบรายงาน (Layout Matrix)" },
]

const COLUMNS: FnReportColumn[] = [
  { header: "บรรทัด", key: "line_no", width: "70px", align: "center" },
  { header: "รหัสบัญชี", key: "account_code", width: "130px" },
  { header: "ชื่อบัญชีภาษาไทย", key: "account_name" },
  { header: "ชื่อบัญชีภาษาอังกฤษ", key: "english_name", width: "180px" },
  { header: "เดือนนี้", key: "cur_month_amount", width: "130px", align: "right", format: "currency" },
  { header: "สะสมปี", key: "ytd_amount", width: "130px", align: "right", format: "currency" },
  { header: "Prefix", key: "prefix_code", width: "80px", align: "center", format: "badge" },
]

export default function FNQ310CPage() {
  return (
    <FnReportView
      programCode="FNQ310C"
      programTitle="สอบถามข้อมูลงบการเงินตามรูปแบบ (Multi-Dimensional Financial Report Inquiry)"
      as400Source="ISZLIB/GLSRC (FNQ310S / SCRN01-02)"
      endpoint="/api/v1/finance/inquiry"
      columns={COLUMNS}
      sortTabs={SORT_TABS}
      defaultSortTab="F1"
      showReportSelector={true}
      showPeriodSelector={true}
      showCompanySelector={true}
      amountKey="cur_month_amount"
      sortKey="line_no"
    />
  )
}
