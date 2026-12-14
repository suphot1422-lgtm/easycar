"use client"

import { RedReportShell } from "../_report/RedReportShell"
import { RPR370_CONFIG } from "../_report/reportConfigs"

export default function RPR370CPage() {
  return <RedReportShell config={RPR370_CONFIG} />
}
