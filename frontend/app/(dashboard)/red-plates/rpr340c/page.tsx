"use client"

import { RedReportShell } from "../_report/RedReportShell"
import { RPR340_CONFIG } from "../_report/reportConfigs"

export default function RPR340CPage() {
  return <RedReportShell config={RPR340_CONFIG} />
}
