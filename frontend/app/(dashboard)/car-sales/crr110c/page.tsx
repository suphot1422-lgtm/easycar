"use client"

import { CustomerMasterReportPage } from "../_customer-report/CustomerMasterReportPage"

export default function CRR110CPage() {
  return (
    <CustomerMasterReportPage
      mode="CRR110C"
      reportTitle="รายงานรายละเอียดประวัติลูกค้า"
      endpoint="/api/v1/car/crr110c"
      excelPrefix="รายงานรายละเอียดประวัติลูกค้า"
    />
  )
}
