"use client"

import { MiraiProgramConfig, MiraiVoucherPage } from "../_shared/MiraiVoucherPage"

const CONFIG: MiraiProgramConfig = {
  prog: "mrm210",
  title: "รับเงินค่าอะไหล่",
  dateFilterMode: "single",
  dateFilterLabel: "วันที่รับเงิน",
  hasSaleTypeFilter: true,
  hasGlLock: true,
  saleTypeEditableInForm: true,
  showSaleTypeBadgeInForm: false,
  docNoLabel: "เลขที่ใบรับเงิน",
  docDateLabel: "วันที่รับเงิน",
  showRecDateField: false,
  recDateLabel: "",
  partyLabel: "ลูกค้า",
  partyCodeLabel: "รหัสลูกค้า",
  partyNameLabel: "ชื่อลูกค้า",
  refNoLabel: "เลขที่ใบกำกับภาษีอ้างอิง",
  showDocDateColumn: false,
  docDateColumnLabel: "",
  showRecDateColumn: false,
  recDateColumnLabel: "",
  docNoColumnLabel: "เลขที่ใบรับเงิน",
  refNoColumnLabel: "เลขที่ใบกำกับภาษีอ้างอิง",
  costFieldMode: "single",
  singleCostLabel: "ต้นทุนอะไหล่",
  partsCostLabel: "",
  accCostLabel: "",
  docNoMaxLength: 15,
  partyCodeMaxLength: 14,
  partyNameMaxLength: 80,
  refNoMaxLength: 15,
  docDateEditableOnEdit: false,
  docDateReadOnlyOnAddWhenProvided: true,
  requirePartyCode: false,
  requireRefNo: false,
  requireNonZeroBeforeVat: false,
  requireRecDate: false,
  enforceVatTotalNum9_2: false,
}

export default function MRM210Page() {
  return <MiraiVoucherPage config={CONFIG} />
}
