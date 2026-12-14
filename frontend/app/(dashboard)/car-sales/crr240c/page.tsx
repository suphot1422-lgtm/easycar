"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR240_CONFIG } from "../_sales-report/reportConfigsA"

export default function CRR240CPage() {
  return <CarSalesReportShell config={CRR240_CONFIG} />
}
