"use client"

import {
  RedPlatesReportView,
  RedPlateReportColumn,
} from "../components/RedPlatesReportView"

const COLUMNS: RedPlateReportColumn[] = [
  { header: "เลขที่เช็ค", key: "cheque_no", width: "110px", align: "center" },
  { header: "วันที่เช็ค", key: "cheque_date", width: "105px", align: "center", format: "date" },
  { header: "วันครบกำหนด", key: "due_date", width: "105px", align: "center", format: "date" },
  { header: "ธนาคาร", key: "bank_code", width: "90px", align: "center" },
  { header: "รหัสลูกค้า", key: "customer_code", width: "95px", align: "center" },
  { header: "ชื่อลูกค้า", key: "customer_name" },
  { header: "ยอดเงินหน้าเช็ค", key: "amount", width: "135px", align: "right", format: "currency" },
  { header: "สถานะ", key: "status", width: "130px", align: "center", format: "badge" },
]

export default function RPR370CPage() {
  return (
    <RedPlatesReportView
      programCode="RPR370C"
      programTitle="รายงาน การเคลื่อนไหวเอกสาร เช็คหักบัญชีธนาคาร"
      as400Source="ISZLIB/REDSRC/RPR370"
      endpoint="/api/v1/red-plates/reports/cheques"
      columns={COLUMNS}
      amountKey="amount"
      sortKey="cheque_no"
      filterOptions={[
        {
          label: "ธนาคาร",
          key: "bank_code",
          options: [
            { label: "ทุกธนาคาร", value: "ALL" },
            { label: "SCB", value: "SCB" },
            { label: "BBL", value: "BBL" },
            { label: "KBANK", value: "KBANK" },
            { label: "KTB", value: "KTB" },
            { label: "BAY", value: "BAY" },
          ],
        },
      ]}
    />
  )
}
