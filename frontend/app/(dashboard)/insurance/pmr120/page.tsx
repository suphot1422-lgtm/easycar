"use client"

import { Badge } from "@/components/ui/badge"
import { InsuranceReportShell } from "../_shared/InsuranceReportShell"

export default function PMR120Page() {
  return (
    <InsuranceReportShell
      title="รายงานสถานะต่อประกัน"
      subtitle="รายงานข้อมูลประกันภัยแยกตามสถานะการติดตามต่อประกันปีถัดไป"
      endpoint="/api/v1/insurance/pmr120"
      defaultCompany="99"
      filterMode="trackYear"
      columns={[
        {
          header: "สถานะ",
          key: "status_name",
          align: "center",
          render: (r) => (
            <Badge className={`text-[10px] ${r.status === "4" ? "bg-pink-100 text-pink-800" : r.status === "3" ? "bg-blue-100 text-blue-800" : r.status === "1" ? "bg-rose-100 text-rose-800" : "bg-emerald-100 text-emerald-800"}`}>
              {r.status_name}
            </Badge>
          ),
        },
        { header: "ใบกำกับ", key: "inv_no", align: "center" },
        { header: "วันที่ขาย", key: "inv_date", align: "center" },
        { header: "ชื่อลูกค้า", key: "customer_name" },
        { header: "โทรศัพท์", key: "phone", align: "center" },
        { header: "เลขตัวถัง", key: "chassis_no" },
        { header: "เลขเครื่อง", key: "engine_no" },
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
