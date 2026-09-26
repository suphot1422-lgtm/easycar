"use client"

import { TaxReportView, TaxReportColumn } from "../components/TaxReportView"

const columns: TaxReportColumn[] = [
  { header: "ประเภทภาษี", key: "type", width: "130px", align: "center", format: "badge" },
  { header: "เลขที่ใบกำกับ/เอกสาร", key: "doc_no", width: "140px", format: "locked_code" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "95px", align: "center" },
  { header: "ชื่อคู่ค้า / ลูกค้า", key: "entity_name", width: "260px", align: "left" },
  { header: "มูลค่าฐานภาษี", key: "base_amount", width: "130px", align: "right", format: "currency" },
  { header: "จำนวนภาษีมูลค่าเพิ่ม", key: "vat_amount", width: "130px", align: "right", format: "currency", className: "text-rose-600 font-bold" },
  { header: "ยอดรวมสุทธิ", key: "total_amount", width: "130px", align: "right", format: "currency", className: "text-emerald-700 font-bold" },
]

const sortTabs = [
  { id: "all", label: "รวมทั้งหมด (ภาษีซื้อ & ภาษีขาย)" },
  { id: "input", label: "เฉพาะภาษีซื้อ (Input VAT)" },
  { id: "output", label: "เฉพาะภาษีขาย (Output VAT)" },
]

export default function APR120CPage() {
  return (
    <TaxReportView
      programCode="APR120C"
      programTitle="รายงานตรวจสอบภาษีมูลค่าเพิ่มประจำวัน (Daily V.A.T. Audit Report)"
      as400Source="ISZLIB/DAYSRC"
      endpoint="/api/v1/tax/daily-audit"
      columns={columns}
      sortTabs={sortTabs}
      defaultSortTab="all"
      showCompanySelector={true}
      showMonthSelector={false}
      showPeriodSelector={false}
      baseAmountKey="base_amount"
      vatAmountKey="vat_amount"
      totalAmountKey="total_amount"
      sortKey="doc_no"
    />
  )
}
