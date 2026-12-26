"use client"

import { InsuranceReportShell } from "../_shared/InsuranceReportShell"

export default function PMR110Page() {
  return (
    <InsuranceReportShell
      title="รายงานข้อมูลประกันภัย (รถใหม่)"
      subtitle="รายการข้อมูลประกันภัยและ พ.ร.บ. ตามใบกำกับภาษีขายรถยนต์ใหม่"
      endpoint="/api/v1/insurance/pmr110"
      defaultCompany="99"
      filterMode="dateRange"
      columns={[
        { header: "ใบกำกับ", key: "inv_no", align: "center" },
        { header: "วันที่ขาย", key: "inv_date", align: "center" },
        { header: "รหัสลูกค้า", key: "customer_code", align: "center" },
        { header: "ชื่อลูกค้า", key: "customer_name" },
        { header: "โทรศัพท์", key: "phone", align: "center" },
        { header: "รุ่นรถ", key: "model_name" },
        { header: "เลขตัวถัง", key: "chassis_no" },
        { header: "บริษัทประกัน", key: "insurer_name" },
        { header: "ทุนประกัน", key: "sum_insured", align: "right", format: "currency" },
        { header: "เบี้ยประกัน", key: "premium", align: "right", format: "currency" },
        { header: "พ.ร.บ.", key: "prb_amount", align: "right", format: "currency" },
        { header: "เริ่ม", key: "start_date", align: "center" },
        { header: "ครบอายุ", key: "end_date", align: "center" },
      ]}
    />
  )
}
