"use client"

import {
  SalReportView,
  SalReportColumn,
  SalSortTab,
} from "../components/SalReportView"

const COLUMNS: SalReportColumn[] = [
  { header: "อันดับ", key: "rank", width: "70px", align: "center", format: "number" },
  { header: "รหัส", key: "code", width: "110px", align: "center" },
  { header: "ชื่อรายการ / รายละเอียด", key: "name" },
  { header: "จำนวนขาย (คัน)", key: "units_sold", width: "120px", align: "center", format: "number" },
  { header: "ยอดขายรวม", key: "revenue", width: "160px", align: "right", format: "currency" },
  { header: "ส่วนแบ่ง (%)", key: "market_share_pct", width: "115px", align: "center", format: "percent" },
  { header: "ส่วนแบ่งสะสม (%)", key: "cumulative_pct", width: "125px", align: "center", format: "percent" },
]

const SORT_TABS: SalSortTab[] = [
  { id: "product", label: "จัดอันดับตามสินค้า" },
  { id: "customer", label: "จัดอันดับตามลูกค้า" },
  { id: "salesman", label: "จัดอันดับตามฝ่ายขาย" },
]

export default function SAR290CPage() {
  return (
    <SalReportView
      programCode="SAR290C"
      programTitle="รายงานวิเคราะห์อันดับยอดขายสินค้า"
      as400Source="ISZLIB/SALSRC/SAR290"
      endpoint="/api/v1/sal/reports/ranking"
      columns={COLUMNS}
      sortTabs={SORT_TABS}
      defaultSortTab="product"
      amountKey="revenue"
      sortKey="rank"
    />
  )
}
