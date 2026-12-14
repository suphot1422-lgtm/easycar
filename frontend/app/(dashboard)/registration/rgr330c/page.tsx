"use client"

import { RegReportShell } from "../_report/RegReportShell"
import { RGR330_CONFIG } from "../_report/reportConfigs"

export default function RGR330CPage() {
  return <RegReportShell config={RGR330_CONFIG} />
}
