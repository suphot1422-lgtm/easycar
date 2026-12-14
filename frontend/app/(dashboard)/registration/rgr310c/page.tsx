"use client"

import { RegReportShell } from "../_report/RegReportShell"
import { RGR310_CONFIG } from "../_report/reportConfigs"

export default function RGR310CPage() {
  return <RegReportShell config={RGR310_CONFIG} />
}
