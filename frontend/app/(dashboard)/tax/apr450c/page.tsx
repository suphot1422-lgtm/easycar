"use client"

import { TaxReportView, TaxReportColumn } from "../components/TaxReportView"

const columns: TaxReportColumn[] = [
  { header: "เลขที่หนังสือรับรอง", key: "cert_no", width: "140px", format: "locked_code" },
  { header: "วันที่หักภาษี", key: "cert_date", width: "95px", align: "center" },
  { header: "รหัสผู้มีเงินได้", key: "vendor_code", width: "85px", align: "center" },
  { header: "ชื่อผู้มีเงินได้ (Vendor / Payee)", key: "vendor_name", width: "240px", align: "left" },
  { header: "เลขประจำตัวผู้เสียภาษี", key: "tax_id", width: "130px", align: "center" },
  { header: "สาขาที่", key: "branch_no", width: "70px", align: "center" },
  { header: "แบบฟอร์ม", key: "form_type", width: "90px", align: "center", format: "badge" },
  { header: "มูลค่าฐานภาษี", key: "base_amount", width: "120px", align: "right", format: "currency" },
  { header: "อัตราภาษี", key: "wht_rate", width: "80px", align: "right", format: "percent" },
  { header: "ภาษีหัก ณ ที่จ่าย", key: "wht_amount", width: "120px", align: "right", format: "currency", className: "text-amber-600 font-bold" },
]

const sortTabs = [
  { id: "cert_no", label: "เรียงตามเลขที่หนังสือรับรอง" },
  { id: "cert_date", label: "เรียงตามวันที่หักภาษี" },
  { id: "form_type", label: "แยกตามแบบ ภ.ง.ด.3 / ภ.ง.ด.53" },
]

export default function APR450CPage() {
  return (
    <TaxReportView
      programCode="APR450C"
      programTitle="รายงานภาษีเงินได้หัก ณ ที่จ่าย (ภ.ง.ด.3 / ภ.ง.ด.53 / ภ.ง.ด.1)"
      as400Source="ISZLIB/PURSRC"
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
