"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR330_CONFIG } from "../_sales-report/reportConfigsB"

export default function CRR330CPage() {
  return <CarSalesReportShell config={CRR330_CONFIG} />
}
