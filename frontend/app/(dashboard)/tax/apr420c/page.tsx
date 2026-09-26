"use client"

import { TaxReportView, TaxReportColumn } from "../components/TaxReportView"

const columns: TaxReportColumn[] = [
  { header: "เลขที่ใบกำกับภาษี", key: "tax_invoice_no", width: "130px", format: "locked_code" },
  { header: "วันที่ใบกำกับ", key: "tax_date", width: "90px", align: "center" },
  { header: "รหัสผู้ขาย", key: "vendor_code", width: "80px", align: "center" },
  { header: "ชื่อผู้ขาย / ผู้ประกอบการ", key: "vendor_name", width: "240px", align: "left" },
  { header: "เลขประจำตัวผู้เสียภาษี", key: "tax_id", width: "130px", align: "center" },
  { header: "สาขาที่", key: "branch_no", width: "70px", align: "center", format: "text" },
  { header: "มูลค่าสินค้า/บริการ", key: "base_amount", width: "120px", align: "right", format: "currency" },
  { header: "ภาษีซื้อ (7%)", key: "vat_amount", width: "110px", align: "right", format: "currency", className: "text-rose-600 font-bold" },
  { header: "ยอดรวมทั้งสิ้น", key: "total_amount", width: "120px", align: "right", format: "currency", className: "text-emerald-700 font-bold" },
  { header: "ใบสำคัญอ้างอิง", key: "ref_voucher_no", width: "100px", align: "center" },
]

const sortTabs = [
  { id: "tax_invoice_no", label: "เรียงตามเลขที่ใบกำกับ" },
  { id: "tax_date", label: "เรียงตามวันที่ใบกำกับ" },
  { id: "vendor_code", label: "เรียงตามรหัสผู้ขาย" },
]

export default function APR420CPage() {
  return (
    <TaxReportView
      programCode="APR420C"
      programTitle="รายงานภาษีซื้อ (Purchase Tax Report)"
      as400Source="ISZLIB/PURSRC"
      endpoint="/api/v1/tax/input-tax"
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
