"use client"

import { MiraiProgramConfig, MiraiVoucherPage } from "../_shared/MiraiVoucherPage"

const CONFIG: MiraiProgramConfig = {
  prog: "mrm230",
  title: "เจ้าหนี้ค่าอะไหล่",
  dateFilterMode: "range",
  dateFilterLabel: "วันที่รับเอกสาร",
  hasSaleTypeFilter: false,
  hasGlLock: false,
  saleTypeEditableInForm: false,
  showSaleTypeBadgeInForm: false,
  docNoLabel: "เลขที่ใบกำกับภาษี",
  docDateLabel: "วันที่ใบกำกับภาษี",
  showRecDateField: true,
  recDateLabel: "วันที่รับเอกสาร",
  partyLabel: "ผู้จำหน่าย",
  partyCodeLabel: "รหัสผู้จำหน่าย",
  partyNameLabel: "ชื่อผู้จำหน่าย",
  refNoLabel: "เลขที่ใบแจ้งหนี้อ้างอิง",
  showDocDateColumn: true,
  docDateColumnLabel: "วันที่ใบกำกับภาษี",
  showRecDateColumn: true,
  recDateColumnLabel: "วันที่รับเอกสาร",
  docNoColumnLabel: "เลขที่ใบกำกับภาษี",
  refNoColumnLabel: "เลขที่ใบแจ้งหนี้อ้างอิง",
  costFieldMode: "none",
  singleCostLabel: "",
  partsCostLabel: "",
  accCostLabel: "",
  docNoMaxLength: 15,
  partyCodeMaxLength: 10,
  partyNameMaxLength: 60,
  refNoMaxLength: 15,
  docDateEditableOnEdit: true,
  docDateReadOnlyOnAddWhenProvided: false,
  requirePartyCode: true,
  requireRefNo: true,
  requireNonZeroBeforeVat: true,
  requireRecDate: true,
  enforceVatTotalNum9_2: true,
}

export default function MRM230Page() {
  return <MiraiVoucherPage config={CONFIG} />
}
