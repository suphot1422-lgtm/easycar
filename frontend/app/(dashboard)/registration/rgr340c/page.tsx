"use client"

import {
  RegistrationReportView,
  RegistrationReportColumn,
  RegistrationFilterOption,
} from "../components/RegistrationReportView"

const COLUMNS: RegistrationReportColumn[] = [
  { header: "เลขที่เอกสาร", key: "doc_no", width: "100px", align: "center" },
  { header: "วันที่จดทะเบียน", key: "reg_date", width: "95px", align: "center", format: "date" },
  { header: "ทะเบียนรถ", key: "plate_no", width: "110px", align: "center" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "รุ่นรถ", key: "model_code", width: "100px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "90px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "ค่าจดทะเบียน", key: "reg_fee", width: "105px", align: "right", format: "currency" },
  { header: "ค่าภาษี", key: "road_tax", width: "100px", align: "right", format: "currency" },
  { header: "ค่าบริการ", key: "service_fee", width: "100px", align: "right", format: "currency" },
  { header: "รวมเงิน (บาท)", key: "total_amount", width: "120px", align: "right", format: "currency" },
]

const FILTER_OPTIONS: RegistrationFilterOption[] = [
  {
    label: "ประจำเดือน",
    key: "year_month",
    options: [
      { label: "ทั้งหมด", value: "ALL" },
      { label: "ม.ค. 26 (2601)", value: "2601" },
      { label: "ก.พ. 26 (2602)", value: "2602" },
      { label: "มี.ค. 26 (2603)", value: "2603" },
      { label: "เม.ย. 26 (2604)", value: "2604" },
      { label: "พ.ค. 26 (2605)", value: "2605" },
      { label: "มิ.ย. 26 (2606)", value: "2606" },
      { label: "ก.ค. 26 (2607)", value: "2607" },
      { label: "ส.ค. 26 (2608)", value: "2608" },
      { label: "ก.ย. 26 (2609)", value: "2609" },
      { label: "ต.ค. 26 (2610)", value: "2610" },
      { label: "พ.ย. 26 (2611)", value: "2611" },
      { label: "ธ.ค. 26 (2612)", value: "2612" },
    ],
  },
]

export default function RGR340CPage() {
  return (
    <RegistrationReportView
      programCode="RGR340C"
      programTitle="รายงาน การจดทะเบียน ประจำเดือน"
      as400Source="ISZLIB/REGSRC/RGR340"
      endpoint="/api/v1/registration/reports/monthly"
      columns={COLUMNS}
      filterOptions={FILTER_OPTIONS}
      amountKey="total_amount"
      sortKey="doc_no"
    />
  )
}
