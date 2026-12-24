"use client"

import { MiraiProgramConfig, MiraiVoucherPage } from "../_shared/MiraiVoucherPage"

const CONFIG: MiraiProgramConfig = {
  prog: "mrm220",
  title: "รับเงินค่าบริการ",
  dateFilterMode: "range",
  dateFilterLabel: "วันที่รับเงิน",
  hasSaleTypeFilter: true,
  hasGlLock: true,
  saleTypeEditableInForm: false,
  showSaleTypeBadgeInForm: true,
  docNoLabel: "เลขที่ใบรับเงิน",
  docDateLabel: "วันที่รับเงิน",
  showRecDateField: false,
  recDateLabel: "",
  partyLabel: "ลูกค้า",
  partyCodeLabel: "รหัสลูกค้า",
  partyNameLabel: "ชื่อลูกค้า",
  refNoLabel: "เลขที่ใบกำกับภาษีอ้างอิง",
  showDocDateColumn: true,
  docDateColumnLabel: "วันที่รับเงิน",
  showRecDateColumn: false,
  recDateColumnLabel: "",
  docNoColumnLabel: "เลขที่ใบรับเงิน",
  refNoColumnLabel: "เลขที่ใบกำกับภาษีอ้างอิง",
  costFieldMode: "split",
  singleCostLabel: "",
  partsCostLabel: "ต้นทุนอะไหล่",
  accCostLabel: "ต้นทุนวัสดุตกแต่ง",
  docNoMaxLength: 15,
  partyCodeMaxLength: 12,
  partyNameMaxLength: 80,
  refNoMaxLength: 15,
  docDateEditableOnEdit: true,
  docDateReadOnlyOnAddWhenProvided: false,
  requirePartyCode: true,
  requireRefNo: true,
  requireNonZeroBeforeVat: true,
  requireRecDate: false,
  enforceVatTotalNum9_2: false,
}

export default function MRM220Page() {
  return <MiraiVoucherPage config={CONFIG} />
}
