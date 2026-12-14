"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR250_CONFIG } from "../_sales-report/reportConfigsA"

export default function CRR250CPage() {
  return <CarSalesReportShell config={CRR250_CONFIG} />
}
