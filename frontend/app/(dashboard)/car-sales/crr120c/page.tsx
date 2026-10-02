"use client"

import { CarSalesReportView } from "../components/CarSalesReportView"

export default function CRR120CPage() {
  return (
    <CarSalesReportView
      reportCode="CRR120C"
      reportTitle="รายงาน รายละเอียดประวัติผู้ค้ำประกัน (Guarantor Detail Report)"
      as400Source="ISZLIB/CARSRC — BIKCM3, BIKMS1"
      endpoint="/api/v1/car/guarantors"
      columns={[
        { header: "บริษัท", key: "company_code", width: "w-20", align: "center", format: "badge" },
        { header: "สาขา", key: "branch_code", width: "w-20", align: "center", format: "badge" },
        { header: "ประเภท", key: "guarantor_type_label", width: "w-28", align: "center", format: "badge" },
        { header: "ชื่อผู้ค้ำประกัน (ไทย)", key: "guarantor_name", format: "text", className: "font-medium text-slate-900 dark:text-slate-100" },
        { header: "เลขประจำตัว/บัตรประชาชน", key: "id_card_tax_no", width: "w-40", format: "text", className: "font-mono" },
        { header: "เบอร์โทรศัพท์", key: "telephone", width: "w-32", format: "text", className: "font-mono" },
        { header: "อาชีพ", key: "occupation", width: "w-32", format: "text" },
        { header: "ที่อยู่ผู้ค้ำประกัน", key: "address_line1", format: "text", className: "truncate max-w-[260px]" },
        { header: "สถานะ", key: "status", width: "w-20", align: "center", format: "badge" },
      ]}
      filterOptions={[
        {
          label: "ประเภทผู้ค้ำ",
          key: "guarantor_type",
          options: [
            { label: "ประเภท: ทั้งหมด", value: "ALL" },
            { label: "1 — บุคคลทั่วไป", value: "1" },
            { label: "2 — นิติบุคคล", value: "2" },
          ],
        },
        {
          label: "สถานะ",
          key: "status",
          options: [
            { label: "สถานะ: ทั้งหมด", value: "ALL" },
            { label: "A — ปกติ (Active)", value: "A" },
            { label: "I — ยกเลิก (Inactive)", value: "I" },
          ],
        },
      ]}
      sortKey="guarantor_name"
    />
  )
}
