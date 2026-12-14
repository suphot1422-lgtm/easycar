"use client"

import { CustomerMasterReportPage } from "../_customer-report/CustomerMasterReportPage"

export default function CRR120CPage() {
  return (
    <CustomerMasterReportPage
      mode="CRR120C"
      reportTitle="รายงานรายละเอียดประวัติผู้ค้ำประกัน"
      endpoint="/api/v1/car/crr120c"
      excelPrefix="รายงานรายละเอียดประวัติผู้ค้ำประกัน"
    />
  )
}
