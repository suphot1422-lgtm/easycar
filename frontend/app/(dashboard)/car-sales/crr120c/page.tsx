"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR120CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR120C"
      reportTitle="รายงาน รายละเอียดประวัติผู้ค้ำประกัน (Guarantor Detail Report)"
      as400Source="ISZLIB/CARSRC — BIKCM3"
      endpoint="/api/v1/car/guarantors"
      columns={[
        { header: "บริษัท", key: "company_code", width: "w-20", align: "center", format: "badge" },
        { header: "สาขา", key: "branch_code", width: "w-20", align: "center", format: "badge" },
        { header: "ชื่อผู้ค้ำประกัน (ไทย)", key: "guarantor_name", format: "text", className: "font-medium" },
        { header: "เลขประจำตัว/บัตรประชาชน", key: "id_card_tax_no", width: "w-40", format: "text", className: "font-mono" },
        { header: "ที่อยู่ผู้ค้ำประกัน", key: "address_line1", format: "text", className: "truncate max-w-[280px]" },
      ]}
      sortKey="guarantor_name"
    />
  )
}
