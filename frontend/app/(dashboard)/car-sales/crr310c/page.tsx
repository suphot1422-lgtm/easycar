"use client"

import { CarSalesReportShell } from "../_sales-report/CarSalesReportShell"
import { CRR310_CONFIG } from "../_sales-report/reportConfigsA"

export default function CRR310CPage() {
  return <CarSalesReportShell config={CRR310_CONFIG} />
}
