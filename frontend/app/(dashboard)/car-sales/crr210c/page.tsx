"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR210_CONFIG } from "../_sales-report/reportConfigsA"

export default function CRR210CPage() {
  return <CarSalesReportShell config={CRR210_CONFIG} />
}
