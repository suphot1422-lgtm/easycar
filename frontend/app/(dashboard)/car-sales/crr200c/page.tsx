"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR200_CONFIG } from "../_sales-report/reportConfigsB"

export default function CRR200CPage() {
  return <CarSalesReportShell config={CRR200_CONFIG} />
}
