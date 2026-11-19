"use client"

import React from "react"
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Printer,
  Search,
  ShoppingCart,
  UserCheck,
  XCircle,
  AlertCircle,
  AlertTriangle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, cn, thaiBahtText } from "@/lib/utils"
import {
  ActionTargetMode,
  ApproverOption,
  CodeOptionItem,
  INPUT_ERROR_CLASS,
  RejectReasonOption,
  formatCustomerCodeWithHyphen,
  formatOrderNo6,
  formatPaymentTypeLabel,
  formatShipMethodLabel,
  formatVatModeLabel,
  fmtPrice2Or3,
} from "./types"

interface Arm120DetailViewProps {
  selectedOrder: any
  actionTargetMode: ActionTargetMode
  detailLoading: boolean
  detailError: string | null
  detailSuccess: string | null
  detailErrorFields: Set<string>
  accountTypes: CodeOptionItem[]
  salesmen: CodeOptionItem[]
  routes: CodeOptionItem[]
  warehouses: CodeOptionItem[]
  approverOptions: ApproverOption[]
  rejectReasonOptions: RejectReasonOption[]
  approveCode: "Y" | "N"
  setApproveCode: (v: "Y" | "N") => void
  approverUser: string
  setApproverUser: (v: string) => void
  rejectReason: string
  setRejectReason: (v: string) => void
  onRejectReasonBlur: () => void
  onOpenRejectLookup: () => void
  note1: string
  setNote1: (v: string) => void
  note2: string
  setNote2: (v: string) => void
  note3: string
  setNote3: (v: string) => void
  itemSearchText: string
  setItemSearchText: (v: string) => void
  quickJumpOrderNo: string
  setQuickJumpOrderNo: (v: string) => void
  onQuickJumpOrder: () => void
  submittingApprove: boolean
  onSubmitApprove: () => void
  onReprintOrder: () => void
  onOpenCancelModal: () => void
  onBackToList: () => void
  onExitProgram: () => void
  clearDetailFieldError: (k: string) => void
}

export function Arm120DetailView({
  selectedOrder,
  actionTargetMode,
  detailLoading,
  detailError,
  detailSuccess,
  detailErrorFields,
  accountTypes,
  salesmen,
  routes,
  warehouses,
  approverOptions,
  rejectReasonOptions,
  approveCode,
  setApproveCode,
  approverUser,
  setApproverUser,
  rejectReason,
  setRejectReason,
  onRejectReasonBlur,
  onOpenRejectLookup,
  note1,
  setNote1,
  note2,
  setNote2,
  note3,
  setNote3,
  itemSearchText,
  setItemSearchText,
  quickJumpOrderNo,
  setQuickJumpOrderNo,
  onQuickJumpOrder,
  submittingApprove,
  onSubmitApprove,
  onReprintOrder,
  onOpenCancelModal,
  onBackToList,
  onExitProgram,
  clearDetailFieldError,
}: Arm120DetailViewProps) {
  const hdr = selectedOrder?.header || {}
  const items: any[] = Array.isArray(selectedOrder?.items) ? selectedOrder.items : []
  const deliveries: any[] = Array.isArray(selectedOrder?.deliveries) ? selectedOrder.deliveries : []

  const isApproveEditable = Boolean(selectedOrder?.can_approve) && actionTargetMode === "approve"
  const isInquiryMode = actionTargetMode === "inquiry"

  const displayedItems = itemSearchText.trim()
    ? items.filter((it) => {
        const q = itemSearchText.trim().toLowerCase()
        return (
          String(it.product_code || "").toLowerCase().includes(q) ||
          String(it.product_name || "").toLowerCase().includes(q)
        )
      })
    : items

  const vatFlag = String(hdr.PSHOM1 || "Y").trim().toUpperCase()
  const vatPct = Number(selectedOrder?.vat_pct ?? (vatFlag === "N" ? 0 : 7))
  const beforeVat = Number(selectedOrder?.before_vat ?? selectedOrder?.total_amount ?? 0)
  const discountTotal = Number(selectedOrder?.discount_total ?? 0)
  const vatAmount = Number(selectedOrder?.vat_amount ?? 0)
  const grandTotal = Number(selectedOrder?.total_amount ?? 0)

  const cmp = String(hdr.CMPOM1 || "99").trim()
  const dep = String(hdr.DEPOM1 || "62").trim()
  const atKey = `${cmp}${dep}`
  const atName =
    hdr.account_type_name ||
    accountTypes.find((a) => a.code === atKey)?.name ||
    dep
  const salesmanCode = String(hdr.DTLOM1 || "").trim()
  const salesmanName =
    hdr.salesman_name ||
    salesmen.find((s) => s.code === salesmanCode)?.name ||
    ""
  const routeCode = String(hdr.STOOM1 || "").trim()
  const routeName =
    hdr.route_name ||
    routes.find((r) => r.code === routeCode)?.name ||
    ""
  const whsCode = String(hdr.WHSOM1 || "MKS").trim()
  const whsName =
    hdr.warehouse_name ||
    warehouses.find((w) => w.code === whsCode)?.name ||
    ""

  const activeRejectName =
    rejectReasonOptions.find((r) => r.code === rejectReason.trim())?.name ||
    (hdr.reject_reason_code === rejectReason.trim() ? hdr.reject_reason_name : "") ||
    ""

  const modeTitle =
    actionTargetMode === "approve"
      ? "พิจารณาอนุมัติใบคำสั่งซื้อลูกค้า"
      : actionTargetMode === "reprint"
      ? "พิมพ์ซ้ำใบคำสั่งซื้อลูกค้า"
      : actionTargetMode === "cancel"
      ? "ยกเลิกใบคำสั่งซื้อลูกค้า"
      : "สอบถามรายละเอียดใบคำสั่งซื้อลูกค้า"

  return (
    <div className="flex flex-col h-full bg-background overflow-hidden text-xs">
      <div className="bg-card border-b border-border px-4 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="p-1.5 bg-blue-600/10 text-blue-600 rounded">
            <ShoppingCart className="w-4 h-4" />
          </div>
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
            {modeTitle} เลขที่ {formatOrderNo6(hdr.ORDOM1)}
          </span>
          {hdr.is_cancelled ? (
            <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[11px]">
              ยกเลิก
            </Badge>
          ) : (
            <Badge className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[11px]">
              ปกติ
            </Badge>
          )}
          <Badge
            variant="outline"
            className={cn(
              "text-[11px]",
              hdr.is_approved
                ? "border-blue-300 text-blue-700 bg-blue-50"
                : hdr.is_rejected
                ? "border-rose-300 text-rose-700 bg-rose-50"
                : "border-amber-300 text-amber-800 bg-amber-50"
            )}
          >
            {hdr.so_status_label || (hdr.is_approved ? "อนุมัติรอส่ง" : "รออนุมัติ")}
          </Badge>
        </div>
        <div className="text-[11px] text-muted-foreground font-mono">
          {hdr.company_name ? `${cmp} — ${hdr.company_name}` : `บริษัท ${cmp}`}
        </div>
      </div>

      {detailError && (
        <div className="mx-3 sm:mx-4 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2 shrink-0">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{detailError}</span>
        </div>
      )}

      {detailSuccess && !detailError && (
        <div className="mx-3 sm:mx-4 mt-2 rounded border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-semibold flex items-center gap-2 shrink-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{detailSuccess}</span>
        </div>
      )}

      <div className="px-3 sm:px-4 pt-2 pb-1 shrink-0">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs px-3.5 py-2.5 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-200 dark:border-slate-800">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <span>1. ข้อมูลหัวเอกสารและเงื่อนไขการสั่งขาย</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                เรียกดูเลขที่ใบสั่งขาย:
              </span>
              <Input
                maxLength={6}
                value={quickJumpOrderNo}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  setQuickJumpOrderNo(e.target.value.replace(/\D/g, ""))
                  clearDetailFieldError("jump_order")
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    onQuickJumpOrder()
                  }
                }}
                className={cn(
                  "h-7 w-24 text-xs font-mono text-center bg-background",
                  detailErrorFields.has("jump_order") && INPUT_ERROR_CLASS
                )}
              />
              <Badge
                variant="outline"
                className="text-[11px] font-mono text-blue-600 border-blue-300 bg-blue-50/50"
              >
                101 — ใบคำสั่งซื้อลูกค้า
              </Badge>
            </div>
          </div>

          {/* Row 1 (Inline): บริษัท · สาขา · แผนก · งวด · เลขที่ · วันที่ */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">บริษัท</span>
              <Input
                disabled
                value={hdr.company_name ? `${cmp} — ${hdr.company_name}` : cmp}
                className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/80 font-medium text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สาขา</span>
              <Input
                disabled
                value={`${hdr.BRNOM1 || "00"}${hdr.branch_name ? ` — ${hdr.branch_name}` : ""}`}
                className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/80 font-medium text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">แผนก</span>
              <Input
                disabled
                value={`${dep}${hdr.department_name ? ` — ${hdr.department_name}` : atName ? ` — ${atName}` : ""}`}
                className="h-7 flex-1 min-w-0 text-xs bg-slate-50 dark:bg-slate-800/80 font-medium text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-1 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">งวด</span>
              <Input
                disabled
                value={hdr.txn_month || "-"}
                className="h-7 flex-1 min-w-0 px-1.5 text-xs font-mono font-semibold text-center bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เลขที่</span>
              <Input
                disabled
                value={formatOrderNo6(hdr.ORDOM1)}
                className="h-7 flex-1 min-w-0 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">วันที่</span>
              <Input
                disabled
                value={hdr.order_date_formatted || "-"}
                className="h-7 flex-1 min-w-0 text-xs font-mono font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
          </div>

          {/* Row 2 (Inline): ลูกค้า · ชำระเงิน · เครดิต */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-8 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ลูกค้า</span>
              <Input
                disabled
                value={
                  hdr.customer_name
                    ? `${formatCustomerCodeWithHyphen(hdr.CNOOM1)} - ${hdr.customer_name}`
                    : formatCustomerCodeWithHyphen(hdr.CNOOM1) || "-"
                }
                title={`${hdr.customer_address1 || ""} ${hdr.customer_address2 || ""}`.trim()}
                className="h-7 flex-1 min-w-0 text-xs font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ชำระเงิน</span>
              <Input
                disabled
                value={hdr.PTYOM1 === "S" ? "เงินสด" : "เงินเชื่อ"}
                className="h-7 flex-1 min-w-0 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">เครดิต</span>
              <Input
                disabled
                value={hdr.PTYOM1 === "S" ? "0" : String(hdr.CRTOM1 ?? 30)}
                className="h-7 flex-1 min-w-0 px-1.5 text-xs font-mono text-right font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
          </div>

          {/* Row 3 (Inline): พนักงานขาย · คลังสินค้า · ภาษี · กำหนดส่ง · สกุลเงิน · อัตราแลกเปลี่ยน */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">พนักงานขาย</span>
              <Input
                disabled
                value={salesmanName ? `${salesmanCode} - ${salesmanName}` : salesmanCode || "-"}
                className="h-7 flex-1 min-w-0 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">คลังสินค้า</span>
              <Input
                disabled
                value={`${whsCode}${whsName ? ` — ${whsName}` : ""}` || "-"}
                className="h-7 flex-1 min-w-0 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ภาษี</span>
              <Input
                disabled
                value={formatVatModeLabel(vatFlag, vatPct)}
                className="h-7 flex-1 min-w-0 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">กำหนดส่ง</span>
              <Input
                disabled
                value={hdr.etd_date_formatted || "-"}
                className="h-7 flex-1 min-w-0 text-xs font-mono font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">สกุลเงิน</span>
              <Input
                disabled
                value={`${hdr.CYTOM1 || "BHT"} - ${hdr.currency_name || "บาท"}`}
                className="h-7 flex-1 min-w-[85px] text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap ml-2">อัตราแลกเปลี่ยน</span>
              <Input
                disabled
                value={Number(hdr.CYROM1 || 1).toFixed(2)}
                className="h-7 w-16 shrink-0 px-1.5 text-xs font-mono font-semibold text-right bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
          </div>

          {/* Row 4 (Inline): หมายเหตุ 1-3 */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุ 1</span>
              <Input
                disabled
                value={String(hdr.RE1OM1 || "").trim()}
                className="h-7 flex-1 min-w-0 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุ 2</span>
              <Input
                disabled
                value={String(hdr.RE2OM1 || "").trim()}
                className="h-7 flex-1 min-w-0 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุ 3</span>
              <Input
                disabled
                value={String(hdr.RE3OM1 || "").trim()}
                className="h-7 flex-1 min-w-0 text-xs font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
              />
            </div>
          </div>
        </div>
      </div>
      <div className="flex-1 min-h-0 flex flex-col px-3 sm:px-4 pb-1.5">
        <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-xs overflow-hidden">
          <div className="px-4 py-1.5 bg-slate-50 dark:bg-slate-800 border-b flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4 text-blue-600" />
              <span className="font-bold text-slate-800 dark:text-slate-200">
                2. รายการสินค้าในใบสั่งขายและยอดคงเหลือในคลัง
              </span>
              <Badge variant="outline" className="font-mono text-xs">
                {items.length} รายการ
              </Badge>
              {selectedOrder?.has_stock_shortage && (
                <Badge className="bg-amber-50 text-amber-800 border-amber-300 text-[11px] gap-1">
                  <AlertTriangle className="w-3 h-3" /> มีรายการสินค้าคงเหลือไม่เพียงพอ
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600">ค้นหารายการ:</span>
              <Input
                value={itemSearchText}
                onChange={(e) => setItemSearchText(e.target.value)}
                className="h-7 text-xs w-44 bg-white dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto min-h-0">
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b">
                <TableRow className="h-8 hover:bg-transparent">
                  <TableHead className="w-10 text-center font-semibold">ลำดับ</TableHead>
                  <TableHead className="w-16 text-center font-semibold">สถานะ</TableHead>
                  <TableHead className="w-28 font-semibold">รหัสสินค้า</TableHead>
                  <TableHead className="font-semibold">ชื่อสินค้า</TableHead>
                  <TableHead className="w-14 text-center font-semibold">สี</TableHead>
                  <TableHead className="w-36 font-semibold">เลขคัสซี / ตัวถัง</TableHead>
                  <TableHead className="w-14 text-center font-semibold">คลัง</TableHead>
                  <TableHead className="w-28 text-right font-semibold">คงเหลือในคลัง</TableHead>
                  <TableHead className="w-24 text-right font-semibold">จำนวนสั่ง</TableHead>
                  <TableHead className="w-20 text-right font-semibold">เผื่อผลิต</TableHead>
                  <TableHead className="w-24 text-right font-semibold">ค้างส่ง</TableHead>
                  <TableHead className="w-24 text-right font-semibold">ราคา/หน่วย</TableHead>
                  <TableHead className="w-16 text-right font-semibold">ส่วนลด %</TableHead>
                  <TableHead className="w-28 text-right font-semibold">จำนวนเงิน (บาท)</TableHead>
                  <TableHead className="w-32 font-semibold">คำอธิบาย</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayedItems.map((it: any, idx: number) => {
                  const isLineCancelled = (it.status || "").trim() === "I" || hdr.is_cancelled
                  const q1 = Number(it.order_qty || 0)
                  const q2 = Number(it.qty2 || 0)
                  const qp1 = Number(it.prod_qty1 || 0)
                  const qp2 = Number(it.prod_qty2 || 0)
                  const b1 = Number(it.balance_qty || 0)
                  const b2 = Number(it.balance_qty2 || 0)
                  const st1 = Number(it.stock_qty1 || 0)
                  const st2 = Number(it.stock_qty2 || 0)
                  const u1 = it.unit1 || ""
                  const u2 = it.unit2 || ""
                  const lineTotal = Number(it.total_amount || 0) + Number(it.prod_extra_amount || 0)

                  return (
                    <TableRow
                      key={idx}
                      className={cn(
                        "h-9 border-b border-border/50",
                        it.is_stock_shortage && "bg-amber-50/40 dark:bg-amber-950/20"
                      )}
                    >
                      <TableCell className="text-center font-mono text-muted-foreground">
                        {it.seq_no || idx + 1}
                      </TableCell>
                      <TableCell className="text-center">
                        {isLineCancelled ? (
                          <span className="bg-rose-50 text-rose-700 border-rose-300 font-medium px-1.5 py-0.5 rounded-full border text-[10px]">
                            ยกเลิก
                          </span>
                        ) : (
                          <span className="bg-emerald-50 text-emerald-700 border-emerald-300 font-medium px-1.5 py-0.5 rounded-full border text-[10px]">
                            ปกติ
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-bold text-red-700">
                        {it.product_code}
                      </TableCell>
                      <TableCell className="font-semibold text-red-700">
                        <div>{it.product_name}</div>
                        {it.name_th2 && (
                          <div className="text-[10px] font-normal text-slate-600">{it.name_th2}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {it.color_code || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-slate-900 dark:text-slate-100">
                        <div>{(it.chassis_no || "").trim() || "-"}</div>
                        {(it.engine_no || "").trim() && (
                          <div className="text-[10px] text-slate-500">เครื่อง: {(it.engine_no || "").trim()}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-center font-mono">
                        {it.warehouse || whsCode}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {it.stock_control === "N" ? (
                          <span className="text-[10px] text-slate-500">ไม่คุมสต็อก</span>
                        ) : (
                          <div className={cn("font-semibold", it.is_stock_shortage ? "text-rose-700" : "text-emerald-700")}>
                            <span>
                              {st1} {u1}
                              {u2 || st2 > 0 ? ` / ${st2} ${u2}` : ""}
                            </span>
                            {it.is_stock_shortage && (
                              <span className="block text-[10px] font-bold text-rose-600">สต็อกไม่พอ</span>
                            )}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono font-semibold">
                        {q1} {u1}
                        {q2 > 0 ? ` / ${q2} ${u2}` : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono text-slate-600">
                        {qp1 > 0 || qp2 > 0 ? `${qp1}${qp2 > 0 ? ` / ${qp2}` : ""}` : "-"}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-amber-700">
                        {b1} {u1}
                        {b2 > 0 ? ` / ${b2} ${u2}` : ""}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        <div>{fmtPrice2Or3(it.unit_price)}</div>
                        {Number(it.price2 || 0) > 0 && (
                          <div className="text-[10px] text-slate-500">{fmtPrice2Or3(it.price2)}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {Number(it.discount_pct || 0).toFixed(1)}
                      </TableCell>
                      <TableCell className="text-right font-mono font-bold text-slate-900 dark:text-slate-100">
                        {formatCurrency(lineTotal)}
                      </TableCell>
                      <TableCell className="text-slate-600">{it.ref_note1 || "-"}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
          {deliveries.length > 0 && (
            <div className="shrink-0 bg-blue-50/40 dark:bg-blue-950/20 border-t px-4 py-1 text-[11px] flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="font-bold text-blue-800 dark:text-blue-300">ประวัติการส่งของ/ออกใบกำกับ:</span>
              {deliveries.slice(0, 5).map((d: any, i: number) => (
                <span key={i} className="font-mono text-slate-700 dark:text-slate-300">
                  เลขที่ {formatOrderNo6(d.delivery_no)} ({d.delivery_date_formatted || "-"}) · จำนวน {d.shipped_qty}
                </span>
              ))}
            </div>
          )}

          <div className="shrink-0 bg-slate-50 dark:bg-slate-800/60 border-t px-4 py-2">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600 text-xs">จำนวนเงินตัวอักษร:</span>
                <span className="font-bold text-blue-700 dark:text-blue-300 text-xs sm:text-sm">
                  ( {thaiBahtText(grandTotal)} )
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full md:w-auto text-xs">
                <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                  <span className="text-[10px] text-slate-500">มูลค่าสินค้าก่อนภาษี</span>
                  <span className="font-mono font-bold text-xs">{formatCurrency(beforeVat)}</span>
                </div>
                <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                  <span className="text-[10px] text-slate-500">ส่วนลดรวม</span>
                  <span className="font-mono font-bold text-xs">{formatCurrency(discountTotal)}</span>
                </div>
                <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border text-right">
                  <span className="text-[10px] text-slate-500">
                    ภาษีมูลค่าเพิ่ม ({formatVatModeLabel(vatFlag, vatPct)})
                  </span>
                  <span className="font-mono font-bold text-xs">{formatCurrency(vatAmount)}</span>
                </div>
                <div className="flex flex-col gap-0.5 px-2.5 py-1 rounded bg-blue-50 dark:bg-blue-950/50 border border-blue-200 text-right">
                  <span className="text-[10px] font-bold text-blue-800">รวมเงินทั้งสิ้น</span>
                  <span className="font-mono font-black text-sm text-blue-700">
                    {formatCurrency(grandTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="px-3 sm:px-4 pb-1.5 shrink-0">
        <div className="bg-emerald-50/40 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3.5 py-2 space-y-2 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-3 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-300 flex items-center gap-1 shrink-0 whitespace-nowrap">
                <UserCheck className="w-3.5 h-3.5" /> ผลการอนุมัติ
              </span>
              <select
                value={approveCode}
                disabled={!isApproveEditable}
                onChange={(e) => {
                  const v = e.target.value as "Y" | "N"
                  setApproveCode(v)
                  if (v === "Y") {
                    setRejectReason("")
                    clearDetailFieldError("reject_reason")
                  } else if (!rejectReason && rejectReasonOptions[0]?.code) {
                    setRejectReason(rejectReasonOptions[0].code)
                  }
                  clearDetailFieldError("approve_code")
                }}
                className={cn(
                  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-900 border border-emerald-300 rounded px-2 text-xs font-bold",
                  isApproveEditable
                    ? "text-emerald-800 dark:text-emerald-300"
                    : "bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              >
                <option value="Y">อนุมัติคำสั่งซื้อ</option>
                <option value="N">ไม่อนุมัติคำสั่งซื้อ</option>
              </select>
            </div>

            <div className="md:col-span-5 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">
                เหตุผลไม่อนุมัติ{approveCode === "N" ? " *" : ""}
              </span>
              <Input
                maxLength={2}
                disabled={!isApproveEditable || approveCode === "Y"}
                value={approveCode === "Y" ? "" : rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value.toUpperCase())
                  clearDetailFieldError("reject_reason")
                }}
                onBlur={onRejectReasonBlur}
                onKeyDown={(e) => {
                  if ((e.key === "F2" || e.key === "F4") && isApproveEditable && approveCode === "N") {
                    e.preventDefault()
                    e.stopPropagation()
                    onOpenRejectLookup()
                  }
                }}
                className={cn(
                  "w-14 h-7 text-xs font-mono text-center bg-white dark:bg-slate-900 shrink-0",
                  (!isApproveEditable || approveCode === "Y") &&
                    "disabled:opacity-80 font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                  detailErrorFields.has("reject_reason") && INPUT_ERROR_CLASS
                )}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isApproveEditable || approveCode === "Y"}
                onClick={onOpenRejectLookup}
                title="ค้นหารหัสเหตุผลไม่อนุมัติ (F2/F4)"
                className="h-7 w-7 p-0 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
              </Button>
              <Input
                disabled
                value={approveCode === "Y" ? "" : activeRejectName || "-"}
                className={cn(
                  "h-7 flex-1 min-w-0 text-xs bg-slate-50 font-semibold text-slate-700 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]",
                  detailErrorFields.has("reject_reason") && INPUT_ERROR_CLASS
                )}
              />
            </div>

            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">ผู้อนุมัติ</span>
              <select
                value={approverUser}
                disabled={!isApproveEditable}
                onChange={(e) => setApproverUser(e.target.value)}
                className={cn(
                  "h-7 flex-1 min-w-0 bg-white dark:bg-slate-900 border border-slate-300 rounded px-2 text-xs",
                  !isApproveEditable &&
                    "font-medium bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              >
                {approverOptions.map((ap) => (
                  <option key={ap.code} value={ap.code}>
                    {ap.code} — {ap.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-x-4 gap-y-2 items-center">
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุอนุมัติ 1</span>
              <Input
                maxLength={30}
                disabled={!isApproveEditable}
                value={note1}
                onChange={(e) => setNote1(e.target.value)}
                className={cn(
                  "h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-900",
                  !isApproveEditable &&
                    "font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุอนุมัติ 2</span>
              <Input
                maxLength={30}
                disabled={!isApproveEditable}
                value={note2}
                onChange={(e) => setNote2(e.target.value)}
                className={cn(
                  "h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-900",
                  !isApproveEditable &&
                    "font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
            <div className="md:col-span-4 flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 shrink-0 whitespace-nowrap">หมายเหตุอนุมัติ 3</span>
              <Input
                maxLength={30}
                disabled={!isApproveEditable}
                value={note3}
                onChange={(e) => setNote3(e.target.value)}
                className={cn(
                  "h-7 flex-1 min-w-0 text-xs bg-white dark:bg-slate-900",
                  !isApproveEditable &&
                    "font-medium text-slate-900 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/80 disabled:opacity-100 [&:disabled]:[-webkit-text-fill-color:currentColor]"
                )}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="border-t bg-card flex items-center justify-between gap-2 px-3 py-1.5 overflow-x-auto whitespace-nowrap shrink-0 text-xs">
        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onBackToList}
            className="h-7 text-xs gap-1 border-slate-300 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> กลับหน้ารายการ (F12)
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={detailLoading}
            onClick={onQuickJumpOrder}
            className="h-7 text-xs gap-1 border-slate-300 shrink-0"
          >
            <Search className="w-3.5 h-3.5" /> ดูใบสั่งขาย (F5)
          </Button>
          {isApproveEditable && (
            <Button
              type="button"
              size="sm"
              disabled={submittingApprove}
              onClick={onSubmitApprove}
              className="h-7 text-xs px-3 bg-emerald-600 hover:bg-emerald-700 text-white gap-1 font-semibold shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submittingApprove ? "กำลังบันทึก..." : "บันทึกผลอนุมัติ (F1)"}
            </Button>
          )}
          {!isInquiryMode && (actionTargetMode === "reprint" || actionTargetMode === "approve") && selectedOrder?.can_reprint && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReprintOrder}
              className="h-7 text-xs gap-1 border-blue-300 text-blue-700 hover:bg-blue-50 font-semibold shrink-0"
            >
              <Printer className="w-3.5 h-3.5" /> พิมพ์ซ้ำใบสั่งขาย (F2)
            </Button>
          )}
          {!isInquiryMode && (actionTargetMode === "cancel" || actionTargetMode === "approve") && selectedOrder?.can_cancel && (
            <Button
              type="button"
              size="sm"
              onClick={onOpenCancelModal}
              className="h-7 text-xs px-3 bg-rose-600 hover:bg-rose-700 text-white gap-1 font-semibold shrink-0"
            >
              <XCircle className="w-3.5 h-3.5" /> ยกเลิกใบสั่งขาย (F4)
            </Button>
          )}
        </div>

        <div className="text-[11px] text-muted-foreground font-mono hidden xl:inline shrink-0">
          ผู้บันทึก : {hdr.USROM1 || "-"} ({hdr.order_date_formatted || "-"}) · สถานะ :{" "}
          {hdr.is_cancelled ? "ยกเลิก" : "ปกติ"}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onExitProgram}
          className="h-7 text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 border-slate-300 shrink-0"
        >
          <ArrowLeft className="mr-1 h-3 w-3" /> ออก (F3)
        </Button>
      </div>
    </div>
  )
}
