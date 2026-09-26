"use client"

import {
  RedPlatesReportView,
  RedPlateReportColumn,
} from "../components/RedPlatesReportView"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่ใบรับเงิน", key: "doc_no", width: "105px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "เลขตัวถัง", key: "chassis_no", width: "160px", align: "center" },
  { header: "ใบสั่งขาย", key: "order_no", width: "100px", align: "center" },
  { header: "วันที่รับมัดจำ", key: "deposit_date", width: "105px", align: "center", format: "date" },
  { header: "วิธีชำระ", key: "payment_type_name", width: "90px", align: "center" },
  { header: "เช็ค/ธนาคาร", key: "cheque_no", width: "120px", align: "center" },
  { header: "เงินมัดจำ", key: "amount", width: "125px", align: "right", format: "currency" },
  { header: "ยอดคงเหลือ", key: "balance_amount", width: "125px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "130px", align: "center", format: "badge" },
]

export default function RPR340CPage() {
  return (
    <RedPlatesReportView
      programCode="RPR340C"
      programTitle="รายงาน สถานะใบรับเงินมัดจำป้ายแดง"
      as400Source="ISZLIB/REDSRC/RPR340"
      endpoint="/api/v1/red-plates/reports/deposit-status"
      columns={COLUMNS}
      amountKey="amount"
      sortKey="customer_code"
      filterOptions={[
        {
          label: "วิธีชำระ",
          key: "payment_type",
          options: [
            { label: "ทั้งหมด", value: "ALL" },
            { label: "เงินสด", value: "L" },
            { label: "เช็ค", value: "C" },
            { label: "โอนเงิน", value: "T" },
          ],
        },
      ]}
    />
  )
}
