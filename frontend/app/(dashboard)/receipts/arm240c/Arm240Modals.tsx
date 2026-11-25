"use client"

import React, { useMemo, useState } from "react"
import { AlertCircle, Check, Search, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { formatCurrency } from "@/lib/utils"
import { Arm240ChequeRow, Arm240FormState, formatDocNo6 } from "./types"

export interface Arm240LookupItem {
  code: string
  name: string
  extra?: string
  group?: string
}

interface LookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  items: Arm240LookupItem[]
  showCustomerGroupFilter?: boolean
  loading?: boolean
  errorMsg?: string | null
  onSelect: (item: Arm240LookupItem) => void
}

export function Arm240LookupModal({
  open,
  onOpenChange,
  title,
  items,
  showCustomerGroupFilter,
  loading,
  errorMsg,
  onSelect,
}: LookupModalProps) {
  const [search, setSearch] = useState("")
  const [groupFilter, setGroupFilter] = useState<"ALL" | "1" | "2">("ALL")

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qNoDash = q.replace(/-/g, "")
    return items.filter((item) => {
      if (showCustomerGroupFilter && groupFilter !== "ALL" && item.group !== groupFilter) {
        return false
      }
      if (!q) return true
      const hay = `${item.code} ${item.name} ${item.extra || ""}`.toLowerCase()
      return hay.includes(q) || hay.replace(/-/g, "").includes(qNoDash)
    })
  }, [items, search, groupFilter, showCustomerGroupFilter])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[82vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-border">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-emerald-600" />
            {title}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            คลิกแถวที่ต้องการเพื่อเลือกข้อมูลเข้าสู่หน้าจอ
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-2.5 border-b border-border flex flex-wrap items-center gap-2 bg-card">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="พิมพ์รหัสหรือชื่อเพื่อค้นหา..."
              className="pl-8 h-8 text-xs"
            />
          </div>
          {showCustomerGroupFilter && (
            <select
              value={groupFilter}
              onChange={(e) => setGroupFilter(e.target.value as "ALL" | "1" | "2")}
              className="h-8 px-2.5 rounded border border-border bg-background text-xs font-medium"
            >
              <option value="ALL">ทุกประเภทลูกหนี้</option>
              <option value="1">บุคคลธรรมดา</option>
              <option value="2">บริษัท / นิติบุคคล</option>
            </select>
          )}
        </div>

        {errorMsg && (
          <div className="mx-5 mt-2 rounded border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex-1 overflow-auto min-h-[240px] max-h-[400px]">
          <Table>
            <TableHeader className="sticky top-0 bg-muted/95 z-10">
              <TableRow className="text-[11px]">
                <TableHead className="w-28 text-center">รหัส</TableHead>
                <TableHead>ชื่อ / รายละเอียด</TableHead>
                {showCustomerGroupFilter && (
                  <TableHead className="w-32 text-center">ประเภท</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={showCustomerGroupFilter ? 3 : 2}
                    className="text-center py-10 text-muted-foreground"
                  >
                    กำลังโหลดข้อมูล...
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={showCustomerGroupFilter ? 3 : 2}
                    className="text-center py-10 text-muted-foreground"
                  >
                    ไม่พบข้อมูลตามคำค้นหา
                  </TableCell>
                </TableRow>
              ) : (
                filtered.slice(0, 150).map((it) => (
                  <TableRow
                    key={`${it.code}-${it.name}`}
                    onClick={() => {
                      onSelect(it)
                      onOpenChange(false)
                    }}
                    className="cursor-pointer hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30"
                  >
                    <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                      {it.code}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{it.name}</div>
                      {it.extra && (
                        <div className="text-[11px] text-muted-foreground">{it.extra}</div>
                      )}
                    </TableCell>
                    {showCustomerGroupFilter && (
                      <TableCell className="text-center text-[11px] text-muted-foreground">
                        {it.group === "1" ? "บุคคลธรรมดา" : "นิติบุคคล"}
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="px-5 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">
            พบทั้งหมด {filtered.length.toLocaleString()} รายการ
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-7 text-xs cursor-pointer"
          >
            ปิดหน้าต่าง (ปุ่มย้อนกลับ)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


interface SelectChequeModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cheques: Arm240ChequeRow[]
  onSelectCheque: (row: Arm240ChequeRow) => void
}

export function Arm240SelectChequeModal({
  open,
  onOpenChange,
  cheques,
  onSelectCheque,
}: SelectChequeModalProps) {
  const [search, setSearch] = useState("")

  const eligible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return cheques.filter((c) => {
      if (!c.can_exchange) return false
      if (!q) return true
      const hay = `${c.doc_no} ${c.cheque_no} ${c.customer_code} ${c.customer_name} ${c.bank_code} ${c.bank_name}`.toLowerCase()
      return hay.includes(q)
    })
  }, [cheques, search])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[82vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-border">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-blue-600" />
            เลือกเช็ครับที่ยังไม่นำฝากเพื่อนำมาเปลี่ยนหรือแลกเช็ค
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            แสดงเฉพาะเช็ครับสถานะเช็ครอฝากที่สามารถทำรายการเปลี่ยนหรือแลกเช็คได้
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-2.5 border-b border-border bg-card">
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขที่เช็ค เลขเอกสาร รหัสลูกหนี้ หรือชื่อลูกหนี้..."
              className="pl-8 h-8 text-xs"
            />
          </div>
        </div>

        <div className="flex-1 overflow-auto min-h-[240px] max-h-[400px]">
          <Table>
            <TableHeader className="sticky top-0 bg-muted/95 z-10">
              <TableRow className="text-[11px]">
                <TableHead className="w-24 text-center">เลขเอกสาร</TableHead>
                <TableHead className="w-24 text-center">เลขที่เช็ค</TableHead>
                <TableHead className="w-24 text-center">วันครบกำหนด</TableHead>
                <TableHead className="w-40">ธนาคาร</TableHead>
                <TableHead>ลูกหนี้</TableHead>
                <TableHead className="w-28 text-right">ยอดเงิน</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {eligible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                    ไม่พบเช็ครอฝากที่สามารถเปลี่ยนหรือแลกได้
                  </TableCell>
                </TableRow>
              ) : (
                eligible.slice(0, 150).map((c) => (
                  <TableRow
                    key={`${c.company_code}-${c.doc_code}-${c.doc_no}-${c.seq_no}`}
                    onClick={() => {
                      onSelectCheque(c)
                      onOpenChange(false)
                    }}
                    className="cursor-pointer hover:bg-blue-50/70 dark:hover:bg-blue-950/30"
                  >
                    <TableCell className="text-center font-mono">{formatDocNo6(c.doc_no)}</TableCell>
                    <TableCell className="text-center font-mono font-bold text-blue-700 dark:text-blue-400">
                      {c.cheque_no}
                    </TableCell>
                    <TableCell className="text-center font-mono">{c.cheque_due_date}</TableCell>
                    <TableCell className="truncate max-w-[160px]">
                      {c.bank_code} — {c.bank_name}
                    </TableCell>
                    <TableCell>
                      <span className="font-mono font-semibold mr-1.5">{c.customer_code_formatted}</span>
                      <span>{c.customer_name}</span>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(c.amount)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <DialogFooter className="px-5 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">
            พบเช็คที่เปลี่ยนได้ทั้งหมด {eligible.length.toLocaleString()} รายการ
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="h-7 text-xs cursor-pointer"
          >
            ปิดหน้าต่าง
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface SaveConfirmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: Arm240FormState
  saving: boolean
  onConfirm: () => void
}

export function Arm240SaveConfirmModal({
  open,
  onOpenChange,
  form,
  saving,
  onConfirm,
}: SaveConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 bg-blue-50/70 dark:bg-blue-950/30 border-b border-border">
          <DialogTitle className="text-sm font-bold text-blue-800 dark:text-blue-300 flex items-center gap-2">
            <Check className="w-4 h-4" />
            ยืนยันการบันทึกรายการเปลี่ยนหรือแลกเช็ค
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300">
            กรุณาตรวจสอบรายละเอียดก่อนยืนยันบันทึกข้อมูลลงระบบ
          </DialogDescription>
        </DialogHeader>

        <div className="p-4 space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-2.5 bg-muted/40 p-3 rounded border border-border">
            <div>
              <span className="text-muted-foreground">เลขที่เอกสาร:</span>{" "}
              <strong className="font-mono text-blue-700 dark:text-blue-400">
                {form.dn_no.trim() ? formatDocNo6(form.dn_no) : "ออกเลขใหม่อัตโนมัติ"}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground">สถานะรายการ:</span>{" "}
              <strong className={form.activity === "A" ? "text-emerald-700" : "text-rose-700"}>
                {form.activity === "A" ? "ใช้งาน" : "ยกเลิก"}
              </strong>
            </div>
            <div>
              <span className="text-muted-foreground">วันที่ทำรายการ:</span>{" "}
              <strong className="font-mono">{form.return_date}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">แผนก:</span>{" "}
              <strong>{form.department_code} — {form.department_name || "-"}</strong>
            </div>
            <div className="col-span-2">
              <span className="text-muted-foreground">ลูกหนี้:</span>{" "}
              <strong>{form.customer_code} — {form.customer_name}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">เลขที่เช็ค:</span>{" "}
              <strong className="font-mono">{form.cheque_no || "-"}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">ธนาคาร:</span>{" "}
              <strong>{form.bank_code} — {form.bank_name || "-"}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">วันครบกำหนดเช็ค:</span>{" "}
              <strong className="font-mono">{form.cheque_due_date}</strong>
            </div>
            <div>
              <span className="text-muted-foreground">จำนวนเงิน:</span>{" "}
              <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                {formatCurrency(form.amount)} บาท
              </strong>
            </div>
          </div>
        </div>

        <DialogFooter className="px-5 py-2.5 border-t border-border bg-muted/20 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            className="h-7 text-xs cursor-pointer"
          >
            กลับไปแก้ไข
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={onConfirm}
            className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white gap-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            {saving ? "กำลังบันทึก..." : "ยืนยันบันทึกข้อมูล"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface CancelConfirmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  dnNo: string
  saving: boolean
  onConfirm: () => void
}

export function Arm240CancelConfirmModal({
  open,
  onOpenChange,
  dnNo,
  saving,
  onConfirm,
}: CancelConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900">
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <Trash2 className="w-4 h-4" />
            ยืนยันการยกเลิกเอกสารเลขที่ {formatDocNo6(dnNo)}
          </DialogTitle>
          <DialogDescription className="text-xs text-rose-600/90 dark:text-rose-300/80">
            ระบบจะปรับสถานะเอกสารเป็นยกเลิก คืนยอดเช็คคืนของลูกหนี้ และคืนสถานะเช็ครับเดิมให้อัตโนมัติ
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="px-5 py-3 bg-muted/20 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            className="h-7 text-xs cursor-pointer"
          >
            ไม่ยกเลิก
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={onConfirm}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white gap-1 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {saving ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
