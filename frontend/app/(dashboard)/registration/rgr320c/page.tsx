"use client"

import { RegReportShell } from "../_report/RegReportShell"
import { RGR320_CONFIG } from "../_report/reportConfigs"

export default function RGR320CPage() {
  return <RegReportShell config={RGR320_CONFIG} />
}
