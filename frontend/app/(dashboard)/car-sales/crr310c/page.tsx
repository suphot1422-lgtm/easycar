"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR310CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR310C"
      reportTitle="รายงานใบแจ้งหนี้/ใบกำกับภาษี ศูนย์บริการประจำวัน (Daily Service Invoices)"
      as400Source="ISZLIB/CARSRC — BIKAM4"
      endpoint="/api/v1/car/service-invoices"
      columns={[
        { header: "เลขที่ใบแจ้งหนี้", key: "invoice_no", width: "w-28", format: "text", className: "font-mono font-bold text-blue-700 dark:text-blue-400" },
        { header: "สาขา", key: "branch_name", width: "w-36", format: "text", className: "font-medium text-slate-700 dark:text-slate-300" },
        { header: "วันที่ใบแจ้งหนี้", key: "invoice_date", width: "w-24", align: "center", format: "date" },
        { header: "รหัสลูกค้า", key: "customer_code", width: "w-24", format: "text", className: "font-mono" },
        { header: "ชื่อลูกค้า", key: "customer_name", format: "text", className: "font-medium" },
        { header: "เลขตัวถัง/คัสซี", key: "chassis_no", width: "w-44", format: "text", className: "font-mono font-semibold" },
        { header: "จำนวนเงินรวม (บาท)", key: "total_amount", width: "w-36", align: "right", format: "currency", className: "font-bold text-emerald-700 dark:text-emerald-400" },
        { header: "ยอดคงค้าง", key: "balance_amount", width: "w-32", align: "right", format: "currency" },
      ]}
      filterOptions={[
        {
          label: "บริษัท",
          key: "company",
          options: [
            { label: "99 — บ.ระยองอีซูซุเซลส์ จก.", value: "99" },
            { label: "88 — บ.อีซูซุระยอง จก.", value: "88" },
            { label: "ทั้งหมด (All)", value: "ALL" },
          ],
        },
        {
          label: "สาขา",
          key: "branch",
          options: [
            { label: "ทั้งหมดทุกสาขา", value: "ALL" },
            { label: "00 — สำนักงานใหญ่", value: "00" },
            { label: "01 — สาขาปลวกแดง", value: "01" },
          ],
        },
      ]}
      defaultFilters={{ company: "99", branch: "ALL" }}
      amountKey="total_amount"
      sortKey="invoice_no"
    />
  )
}
