"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR290_CONFIG } from "../_sales-report/reportConfigsB"

export default function CRR290CPage() {
  return <CarSalesReportShell config={CRR290_CONFIG} />
}
