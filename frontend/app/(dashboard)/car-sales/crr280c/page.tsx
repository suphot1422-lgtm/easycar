"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR280_CONFIG } from "../_sales-report/reportConfigsB"

export default function CRR280CPage() {
  return <CarSalesReportShell config={CRR280_CONFIG} />
}
