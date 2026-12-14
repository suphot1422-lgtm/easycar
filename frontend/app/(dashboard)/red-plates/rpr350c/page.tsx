"use client"

import { RedReportShell } from "../_report/RedReportShell"
import { RPR350_CONFIG } from "../_report/reportConfigs"

export default function RPR350CPage() {
  return <RedReportShell config={RPR350_CONFIG} />
}
