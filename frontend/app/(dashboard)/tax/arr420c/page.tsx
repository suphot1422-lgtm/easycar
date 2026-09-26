"use client"

import { TaxReportView, TaxReportColumn } from "../components/TaxReportView"

const columns: TaxReportColumn[] = [
  { header: "เลขที่ใบกำกับภาษีขาย", key: "tax_invoice_no", width: "130px", format: "locked_code" },
  { header: "วันที่ใบกำกับ", key: "tax_date", width: "90px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "80px", align: "center" },
  { header: "ชื่อผู้ซื้อสินค้า / ผู้รับบริการ", key: "customer_name", width: "240px", align: "left" },
  { header: "เลขประจำตัวผู้เสียภาษี (13 หลัก)", key: "tax_id", width: "140px", align: "center" },
  { header: "สถานประกอบการ / ที่อยู่", key: "address", width: "200px", align: "left" },
  { header: "มูลค่าสินค้า/บริการ", key: "base_amount", width: "120px", align: "right", format: "currency" },
  { header: "ภาษีขาย (7%)", key: "vat_amount", width: "110px", align: "right", format: "currency", className: "text-rose-600 font-bold" },
  { header: "ยอดรวมทั้งสิ้น", key: "total_amount", width: "120px", align: "right", format: "currency", className: "text-emerald-700 font-bold" },
  { header: "สถานะ", key: "status", width: "90px", align: "center", format: "badge" },
]

const sortTabs = [
  { id: "tax_invoice_no", label: "เรียงตามเลขที่ใบกำกับ" },
  { id: "tax_date", label: "เรียงตามวันที่ใบกำกับ" },
  { id: "customer_name", label: "เรียงตามชื่อลูกค้า" },
]

export default function ARR420CPage() {
  return (
    <TaxReportView
      programCode="ARR420C"
      programTitle="รายงานภาษีขาย (Sales Tax Report)"
      as400Source="ISZLIB/CUSSRC"
      endpoint="/api/v1/tax/output-tax"
      columns={columns}
      sortTabs={sortTabs}
      defaultSortTab="tax_invoice_no"
      showCompanySelector={true}
      showMonthSelector={true}
      showPeriodSelector={true}
      baseAmountKey="base_amount"
      vatAmountKey="vat_amount"
      totalAmountKey="total_amount"
      sortKey="tax_invoice_no"
    />
  )
}
