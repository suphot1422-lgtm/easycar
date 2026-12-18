"use client"

import { SetupReportView, SetupReportCol } from "../components/SetupReportView"

const COLUMNS: SetupReportCol[] = [
  { key: "line_no", header: "บรรทัด", align: "center", widthClass: "w-16", mono: true },
  { key: "eng_name", header: "ข้อความ (อังกฤษ)", widthClass: "w-36", mono: true },
  { key: "thai_name", header: "ข้อความ (ไทย)" },
  { key: "seq_no", header: "ลำดับ", align: "center", widthClass: "w-14", mono: true },
  { key: "start_acc", header: "บัญชีเริ่มต้น", widthClass: "w-28", mono: true },
  { key: "end_acc", header: "บัญชีสิ้นสุด", widthClass: "w-28", mono: true },
  { key: "action_code", header: "วิธี", align: "center", widthClass: "w-14", mono: true },
  { key: "to_col", header: "คอลัมน์", align: "center", widthClass: "w-14", mono: true },
  { key: "org_formatted", header: "รหัสหน่วยงาน", align: "center", widthClass: "w-28", mono: true },
  { key: "val_type", header: "มูลค่า", align: "center", widthClass: "w-14", mono: true },
]

export default function FNR120CPage() {
  return (
    <SetupReportView
      title="รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน"
      subtitle="แสดงช่วงรหัสบัญชี วิธีคำนวณ และหน่วยงานที่ผูกไว้ในแต่ละบรรทัดรายงาน"
      endpoint="/api/v1/finance/setup/reports/fnr120"
      exportName="รายงานรหัสบัญชีภายใต้บรรทัดรูปแบบรายงาน"
      columns={COLUMNS}
      showReportFilter={true}
    />
  )
}
