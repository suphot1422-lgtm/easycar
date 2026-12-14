"use client"

import { RegReportShell } from "../_report/RegReportShell"
import { RGR340_CONFIG } from "../_report/reportConfigs"

export default function RGR340CPage() {
  return <RegReportShell config={RGR340_CONFIG} />
}
