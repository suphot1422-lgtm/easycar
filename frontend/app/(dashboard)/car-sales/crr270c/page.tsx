"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR270_CONFIG } from "../_sales-report/reportConfigsB"

export default function CRR270CPage() {
  return <CarSalesReportShell config={CRR270_CONFIG} />
}
