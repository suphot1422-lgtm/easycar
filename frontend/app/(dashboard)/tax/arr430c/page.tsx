"use client"

import { TaxReportView, TaxReportColumn } from "../components/TaxReportView"

const columns: TaxReportColumn[] = [
  { header: "เลขที่หนังสือรับรอง", key: "cert_no", width: "140px", format: "locked_code" },
  { header: "วันที่ออกหนังสือ", key: "cert_date", width: "95px", align: "center" },
  { header: "รหัสคู่ค้า", key: "vendor_code", width: "85px", align: "center" },
  { header: "ชื่อคู่ค้า / ผู้มีเงินได้", key: "vendor_name", width: "240px", align: "left" },
  { header: "เลขประจำตัวผู้เสียภาษี (13 หลัก)", key: "tax_id", width: "140px", align: "center" },
  { header: "แบบฟอร์ม", key: "form_type", width: "85px", align: "center", format: "badge" },
  { header: "มูลค่าฐานภาษี", key: "base_amount", width: "120px", align: "right", format: "currency" },
  { header: "อัตราภาษี", key: "wht_rate", width: "80px", align: "right", format: "percent" },
  { header: "ภาษีหัก ณ ที่จ่าย", key: "wht_amount", width: "120px", align: "right", format: "currency", className: "text-amber-600 font-bold" },
  { header: "สถานะ", key: "status", width: "90px", align: "center", format: "badge" },
]

const sortTabs = [
  { id: "cert_no", label: "เรียงตามเลขที่หนังสือรับรอง" },
  { id: "cert_date", label: "เรียงตามวันที่ออกหนังสือ" },
  { id: "wht_rate", label: "เรียงตามอัตราภาษี (1%, 3%)" },
]

export default function ARR430CPage() {
  return (
    <TaxReportView
      programCode="ARR430C"
      programTitle="รายงานหนังสือรับรองการหักภาษี ณ.ที่จ่าย (Withholding Tax Certificate Report)"
      as400Source="ISZLIB/CUSSRC"
      endpoint="/api/v1/tax/withholding"
      columns={columns}
      sortTabs={sortTabs}
      defaultSortTab="cert_no"
      showCompanySelector={true}
      showMonthSelector={false}
      showPeriodSelector={false}
      baseAmountKey="base_amount"
      vatAmountKey="wht_amount"
      totalAmountKey="base_amount"
      sortKey="cert_no"
    />
  )
}
