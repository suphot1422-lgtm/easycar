"use client"

import { RegReportShell } from "../_report/RegReportShell"
import { RGR110_CONFIG } from "../_report/reportConfigs"

export default function RGR110CPage() {
  return <RegReportShell config={RGR110_CONFIG} />
}
