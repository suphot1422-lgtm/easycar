"use client"

import { CustomerMasterReportPage } from "../_customer-report/CustomerMasterReportPage"

export default function CRR130CPage() {
  return (
    <CustomerMasterReportPage
      mode="CRR130C"
      reportTitle="รายงานสถานะลูกค้า แยกตามประเภท"
      endpoint="/api/v1/car/crr130c"
      excelPrefix="รายงานสถานะลูกค้าแยกตามประเภท"
    />
  )
}
