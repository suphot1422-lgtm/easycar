"use client"

import React from "react"
import { Search, XCircle, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  CodeOptionItem,
  CustomerLookupItem,
  LookupModalType,
  RejectReasonOption,
  formatCustomerCodeWithHyphen,
  formatOrderNo6,
} from "./types"

interface Arm120LookupModalProps {
  lookupType: LookupModalType
  onClose: () => void
  searchQuery: string
  setSearchQuery: (v: string) => void
  companies: CodeOptionItem[]
  branches: CodeOptionItem[]
  departments: CodeOptionItem[]
  rejectReasons: RejectReasonOption[]
  customers: CustomerLookupItem[]
  loadingCustomers: boolean
  onSelectCompany: (code: string) => void
  onSelectBranch: (code: string) => void
  onSelectDepartment: (code: string) => void
  onSelectCustomer: (c: CustomerLookupItem) => void
  onSelectRejectReason: (r: RejectReasonOption) => void
}

export function Arm120LookupModal({
  lookupType,
  onClose,
  searchQuery,
  setSearchQuery,
  companies,
  branches,
  departments,
  rejectReasons,
  customers,
  loadingCustomers,
  onSelectCompany,
  onSelectBranch,
  onSelectDepartment,
  onSelectCustomer,
  onSelectRejectReason,
}: Arm120LookupModalProps) {
  const q = searchQuery.trim().toLowerCase()

  const title =
    lookupType === "COMPANY"
      ? "ค้นหารหัสบริษัท"
      : lookupType === "BRANCH"
      ? "ค้นหารหัสสาขา"
      : lookupType === "DEPARTMENT"
      ? "ค้นหารหัสแผนก"
      : lookupType === "CUSTOMER"
      ? "ค้นหารหัสลูกค้า"
      : "ค้นหารหัสเหตุผลไม่อนุมัติ"

  const codeItems: CodeOptionItem[] =
    lookupType === "COMPANY"
      ? companies
      : lookupType === "BRANCH"
      ? branches
      : lookupType === "DEPARTMENT"
      ? departments
      : lookupType === "REJECT_REASON"
      ? rejectReasons
      : []

  const filteredCodeItems = codeItems.filter(
    (it) =>
      !q ||
      it.code.toLowerCase().includes(q) ||
      it.name.toLowerCase().includes(q)
  )

  const filteredCustomers = customers.filter(
    (c) =>
      !q ||
      c.customer_code.toLowerCase().includes(q) ||
      c.customer_name.toLowerCase().includes(q)
  )

  return (
    <Dialog open={lookupType !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        showClose={false}
        className="max-w-2xl max-h-[85vh] flex flex-col p-0 overflow-hidden bg-background border shadow-2xl rounded-lg text-xs"
      >
        <DialogHeader className="px-4 py-2.5 border-b bg-muted/30 shrink-0">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-blue-600" />
            <span>{title}</span>
          </DialogTitle>
        </DialogHeader>

        <div className="px-4 py-2 border-b bg-card shrink-0">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-7 pl-8 text-xs bg-background"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto min-h-0">
          {lookupType === "CUSTOMER" ? (
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 border-b">
                <TableRow className="h-8">
                  <TableHead className="w-28 font-semibold">รหัสลูกค้า</TableHead>
                  <TableHead className="font-semibold">ชื่อลูกค้า</TableHead>
                  <TableHead className="font-semibold">ที่อยู่</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingCustomers ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                      กำลังค้นหาข้อมูลลูกค้า...
                    </TableCell>
                  </TableRow>
                ) : filteredCustomers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center py-8 text-muted-foreground">
                      ไม่พบข้อมูลลูกค้าที่ตรงกับคำค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCustomers.map((c) => (
                    <TableRow
                      key={c.customer_code}
                      onClick={() => onSelectCustomer(c)}
                      className="h-9 cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30 border-b border-border/50"
                    >
                      <TableCell className="font-mono font-bold text-blue-700">
                        {formatCustomerCodeWithHyphen(c.customer_code)}
                      </TableCell>
                      <TableCell className="font-semibold">{c.customer_name}</TableCell>
                      <TableCell className="text-muted-foreground truncate max-w-[220px]">
                        {c.address || "-"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          ) : (
            <Table className="text-xs border-collapse">
              <TableHeader className="sticky top-0 bg-slate-100 dark:bg-slate-800 border-b">
                <TableRow className="h-8">
                  <TableHead className="w-28 text-center font-semibold">รหัส</TableHead>
                  <TableHead className="font-semibold">คำอธิบาย</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lookupType !== "REJECT_REASON" && (
                  <TableRow
                    onClick={() => {
                      if (lookupType === "COMPANY") onSelectCompany("ALL")
                      else if (lookupType === "BRANCH") onSelectBranch("ALL")
                      else if (lookupType === "DEPARTMENT") onSelectDepartment("ALL")
                    }}
                    className="h-9 cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30 border-b border-border/50 bg-slate-50/60"
                  >
                    <TableCell className="text-center font-mono font-bold text-slate-600">
                      ทั้งหมด
                    </TableCell>
                    <TableCell className="font-semibold text-slate-700">
                      แสดงข้อมูลทุกรายการ
                    </TableCell>
                  </TableRow>
                )}
                {filteredCodeItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={2} className="text-center py-8 text-muted-foreground">
                      ไม่พบข้อมูลที่ตรงกับคำค้นหา
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredCodeItems.map((it) => (
                    <TableRow
                      key={it.code}
                      onClick={() => {
                        if (lookupType === "COMPANY") onSelectCompany(it.code)
                        else if (lookupType === "BRANCH") onSelectBranch(it.code)
                        else if (lookupType === "DEPARTMENT") onSelectDepartment(it.code)
                        else if (lookupType === "REJECT_REASON") onSelectRejectReason(it)
                      }}
                      className="h-9 cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30 border-b border-border/50"
                    >
                      <TableCell className="text-center font-mono font-bold text-blue-700">
                        {it.code}
                      </TableCell>
                      <TableCell className="font-semibold">{it.name}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="px-4 py-2 border-t bg-muted/20 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-muted-foreground">
            คลิกที่รายการเพื่อเลือกใช้งานทันที
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-7 text-xs"
          >
            ปิดหน้าต่าง (F12)
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface Arm120CancelModalProps {
  open: boolean
  onClose: () => void
  selectedOrder: any
  cancelReason: string
  setCancelReason: (v: string) => void
  submitting: boolean
  cancelError: string | null
  onConfirm: () => void
}

export function Arm120CancelModal({
  open,
  onClose,
  selectedOrder,
  cancelReason,
  setCancelReason,
  submitting,
  cancelError,
  onConfirm,
}: Arm120CancelModalProps) {
  const hdr = selectedOrder?.header || {}
  const grandTotal = Number(selectedOrder?.total_amount || 0)

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent
        showClose={false}
        className="max-w-md p-0 overflow-hidden bg-background border shadow-2xl rounded-lg text-xs"
      >
        <DialogHeader className="px-4 py-2.5 border-b bg-rose-50/60 dark:bg-rose-950/30">
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
            <XCircle className="w-4 h-4" />
            ยืนยันการยกเลิกใบคำสั่งซื้อลูกค้าเลขที่ {formatOrderNo6(hdr.ORDOM1)}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-3 p-4">
          <div className="rounded border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-2.5 space-y-1">
            <div>
              <span className="text-muted-foreground">ลูกค้า: </span>
              <strong className="text-foreground">
                {formatCustomerCodeWithHyphen(hdr.CNOOM1)} · {hdr.customer_name || "-"}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground">ยอดเงินรวมสุทธิ: </span>
              <strong className="font-mono text-rose-700 dark:text-rose-400">
                {formatCurrency(grandTotal)} บาท
              </strong>
            </div>
            <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
              ( {thaiBahtText(grandTotal)} )
            </div>
          </div>

          <p className="text-slate-600 dark:text-slate-300">
            ใบคำสั่งซื้อนี้ยังไม่มีการส่งสินค้าและออกใบกำกับภาษี สามารถยกเลิกเอกสารและคืนยอดวงเงินได้
          </p>

          <div>
            <label className="block font-medium mb-1">หมายเหตุ / สาเหตุการยกเลิก:</label>
            <Input
              maxLength={30}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="h-7 text-xs bg-background"
            />
          </div>

          {cancelError && (
            <div className="rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{cancelError}</span>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-4 py-2.5 border-t bg-muted/20">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onClose}
            className="h-7 text-xs"
          >
            ปิดหน้าต่าง (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={submitting}
            onClick={onConfirm}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {submitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิก (F4)"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
