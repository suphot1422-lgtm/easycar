"use client"

import { RedReportShell } from "../_report/RedReportShell"
import { RPR320_CONFIG } from "../_report/reportConfigs"

export default function RPR320CPage() {
  return <RedReportShell config={RPR320_CONFIG} />
}
