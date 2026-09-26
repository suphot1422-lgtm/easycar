"use client"

import { TaxReportView, TaxReportColumn } from "../components/TaxReportView"

const columns: TaxReportColumn[] = [
  { header: "เลขที่ใบส่งของ/เอกสาร", key: "delivery_no", width: "140px", format: "locked_code" },
  { header: "วันที่เอกสาร", key: "doc_date", width: "95px", align: "center" },
  { header: "รหัสผู้ขาย", key: "vendor_code", width: "85px", align: "center" },
  { header: "ชื่อผู้ขาย / เจ้าหนี้", key: "vendor_name", width: "250px", align: "left" },
  { header: "มูลค่าสินค้า/บริการ", key: "base_amount", width: "130px", align: "right", format: "currency" },
  { header: "ภาษีซื้อยังไม่ถึงกำหนด", key: "vat_amount", width: "130px", align: "right", format: "currency", className: "text-amber-600 font-bold" },
  { header: "ยอดรวมทั้งสิ้น", key: "total_amount", width: "130px", align: "right", format: "currency", className: "text-slate-800 font-bold" },
  { header: "เลขที่ใบสำคัญ", key: "voucher_no", width: "100px", align: "center" },
  { header: "สถานะภาษี", key: "status", width: "130px", align: "center", format: "badge" },
]

const sortTabs = [
  { id: "delivery_no", label: "เรียงตามเลขที่เอกสาร" },
  { id: "doc_date", label: "เรียงตามวันที่เอกสาร" },
  { id: "vendor_code", label: "เรียงตามรหัสผู้ขาย" },
]

export default function APR300CPage() {
  return (
    <TaxReportView
      programCode="APR300C"
      programTitle="รายงานภาษีซื้อที่ยังไม่ถึงกำหนด (Undue Purchase Tax Report)"
      as400Source="ISZLIB/PURSRC"
      endpoint="/api/v1/tax/undue-tax"
      columns={columns}
      sortTabs={sortTabs}
      defaultSortTab="delivery_no"
      showCompanySelector={true}
      showMonthSelector={false}
      showPeriodSelector={false}
      baseAmountKey="base_amount"
      vatAmountKey="vat_amount"
      totalAmountKey="total_amount"
      sortKey="delivery_no"
    />
  )
}
