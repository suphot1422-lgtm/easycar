"use client"

import { MiraiProgramConfig, MiraiVoucherPage } from "../_shared/MiraiVoucherPage"

const CONFIG: MiraiProgramConfig = {
  prog: "mrm240",
  title: "เจ้าหนี้ค่าบริการ",
  dateFilterMode: "range",
  dateFilterLabel: "วันที่ใบแจ้งหนี้",
  hasSaleTypeFilter: false,
  hasGlLock: false,
  saleTypeEditableInForm: false,
  showSaleTypeBadgeInForm: false,
  docNoLabel: "เลขที่ใบกำกับภาษี",
  docDateLabel: "วันที่ใบแจ้งหนี้",
  showRecDateField: true,
  recDateLabel: "วันที่รับเอกสาร",
  partyLabel: "ผู้จำหน่าย",
  partyCodeLabel: "รหัสผู้จำหน่าย",
  partyNameLabel: "ชื่อผู้จำหน่าย",
  refNoLabel: "เลขที่ใบสั่งซ่อม",
  showDocDateColumn: true,
  docDateColumnLabel: "วันที่ใบแจ้งหนี้",
  showRecDateColumn: false,
  recDateColumnLabel: "",
  docNoColumnLabel: "เลขที่ใบกำกับภาษี",
  refNoColumnLabel: "เลขที่ใบสั่งซ่อม",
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

export default function MRM240Page() {
  return <MiraiVoucherPage config={CONFIG} />
}
