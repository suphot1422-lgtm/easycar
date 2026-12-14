"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR220_CONFIG } from "../_sales-report/reportConfigsA"

export default function CRR220CPage() {
  return <CarSalesReportShell config={CRR220_CONFIG} />
}
