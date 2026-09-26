"use client"

import {
  RegistrationReportView,
  RegistrationReportColumn,
  RegistrationFilterOption,
} from "../components/RegistrationReportView"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "รุ่นรถ", key: "model_code", width: "100px", align: "center" },
  { header: "ทะเบียนรถ", key: "plate_no", width: "110px", align: "center" },
  { header: "ค่าจดทะเบียน", key: "reg_fee", width: "110px", align: "right", format: "currency" },
  { header: "ค่าภาษีป้าย", key: "road_tax", width: "100px", align: "right", format: "currency" },
  { header: "ค่าบริการ", key: "service_fee", width: "100px", align: "right", format: "currency" },
  { header: "รวมเงิน (บาท)", key: "total_amount", width: "120px", align: "right", format: "currency" },
  { header: "วันที่จดทะเบียน", key: "reg_date", width: "95px", align: "center", format: "date" },
  { header: "สถานะ", key: "status", width: "105px", align: "center", format: "badge" },
]

const FILTER_OPTIONS: RegistrationFilterOption[] = [
  {
    label: "สถานะ",
    key: "status",
    options: [
      { label: "ทั้งหมด", value: "ALL" },
      { label: "จดทะเบียนแล้ว (C)", value: "C" },
      { label: "รอดำเนินการ (A)", value: "A" },
    ],
  },
]

export default function RGR320CPage() {
  return (
    <RegistrationReportView
      programCode="RGR320C"
      programTitle="รายงาน สถานะค่าจดทะเบียน"
      as400Source="ISZLIB/REGSRC/RGR320"
      endpoint="/api/v1/registration/reports/status"
      columns={COLUMNS}
      filterOptions={FILTER_OPTIONS}
      amountKey="total_amount"
      sortKey="customer_code"
    />
  )
}
