"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR260_CONFIG } from "../_sales-report/reportConfigsA"

export default function CRR260CPage() {
  return <CarSalesReportShell config={CRR260_CONFIG} />
}
