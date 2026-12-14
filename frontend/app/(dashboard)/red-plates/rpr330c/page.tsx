"use client"

import { RedReportShell } from "../_report/RedReportShell"
import { RPR330_CONFIG } from "../_report/reportConfigs"

export default function RPR330CPage() {
  return <RedReportShell config={RPR330_CONFIG} />
}
