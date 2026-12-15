import { GlReportConfig } from "./types"
import { SETUP_LINK_CONFIGS, SETUP_REPORT_CONFIGS } from "./setupConfigs"
import { DAILY_REPORT_CONFIGS } from "./dailyConfigs"
import { MONTHLY_MORE_CONFIGS, MONTHLY_REPORT_CONFIGS } from "./monthlyConfigs"

export const GL_REPORT_CONFIGS: Record<string, GlReportConfig> = {
  ...SETUP_REPORT_CONFIGS,
  ...SETUP_LINK_CONFIGS,
  ...DAILY_REPORT_CONFIGS,
  ...MONTHLY_REPORT_CONFIGS,
  ...MONTHLY_MORE_CONFIGS,
}
