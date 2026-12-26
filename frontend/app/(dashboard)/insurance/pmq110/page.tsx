"use client"

import { Badge } from "@/components/ui/badge"
import { InsuranceReportShell } from "../_shared/InsuranceReportShell"

export default function PMQ110Page() {
  return (
    <InsuranceReportShell
      title="สอบถามข้อมูลสถานะการต่อประกัน"
      subtitle="สอบถามข้อมูลการติดตามต่อประกันภัยปีถัดไป (สีแดง=ปฏิเสธ · สีเขียว=ดำเนินการ · สีน้ำเงิน=อนุมัติ · สีชมพู=ชำระแล้ว)"
      endpoint="/api/v1/insurance/pmq110"
      defaultCompany="99"
      filterMode="trackYear"
      rowClassName={(r) =>
        r.status === "1"
          ? "bg-rose-50/40"
          : r.status === "2"
            ? "bg-emerald-50/40"
            : r.status === "3"
              ? "bg-blue-50/40"
              : r.status === "4"
                ? "bg-pink-50/40"
                : ""
      }
      columns={[
        { header: "ใบกำกับ", key: "inv_no", align: "center" },
        { header: "วันที่ขาย", key: "inv_date", align: "center" },
        { header: "ใบคำขอ", key: "order_no", align: "center" },
        { header: "รหัสลูกค้า", key: "customer_code", align: "center" },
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
        {
          header: "สถานะ",
          key: "status_name",
          align: "center",
          render: (r) => (
            <Badge className={`text-[10px] ${r.status === "1" ? "bg-rose-100 text-rose-800" : r.status === "2" ? "bg-emerald-100 text-emerald-800" : r.status === "3" ? "bg-blue-100 text-blue-800" : r.status === "4" ? "bg-pink-100 text-pink-800" : "bg-slate-100 text-slate-600"}`}>
              {r.status_name}
            </Badge>
          ),
        },
      ]}
    />
  )
}
