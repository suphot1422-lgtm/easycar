"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR281_CONFIG } from "../_sales-report/reportConfigsB"

export default function CRR281CPage() {
  return <CarSalesReportShell config={CRR281_CONFIG} />
}
