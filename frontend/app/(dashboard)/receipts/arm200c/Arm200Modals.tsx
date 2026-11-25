"use client"

import React, { useMemo, useState } from "react"
import { AlertCircle, Check, Plus, Printer, Search, ShoppingCart } from "lucide-react"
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
import { formatCurrency, thaiBahtText } from "@/lib/utils"
import {
  Arm200BillingLine,
  Arm200CustomerItem,
  Arm200FormHeader,
  Arm200FormMode,
} from "./types"

export interface LookupDialogItem {
  code: string
  name: string
  extra?: string
  group?: string
}

interface LookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  items: LookupDialogItem[]
  showCustomerGroupFilter?: boolean
  onSelect: (item: LookupDialogItem) => void
}

export function Arm200LookupModal({
  open,
  onOpenChange,
  title,
  items,
  showCustomerGroupFilter,
  onSelect,
}: LookupModalProps) {
  const [search, setSearch] = useState("")
  const [groupFilter, setGroupFilter] = useState<"ALL" | "1" | "2">("ALL")

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const qNodash = q.replace(/-/g, "")
    return items.filter((item) => {
      if (showCustomerGroupFilter && groupFilter !== "ALL" && item.group !== groupFilter) {
        return false
      }
      if (!q) return true
      const hay = `${item.code} ${item.name} ${item.extra || ""}`.toLowerCase()
      return hay.includes(q) || hay.replace(/-/g, "").includes(qNodash)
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
            คลิกหรือดับเบิลคลิกแถวที่ต้องการเพื่อเลือกข้อมูล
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
              onChange={(e) => setGroupFilter(e.target.value as any)}
              className="h-8 px-2.5 rounded border border-border bg-background text-xs font-medium"
            >
              <option value="ALL">ทุกประเภทลูกหนี้</option>
              <option value="1">บุคคลธรรมดา</option>
              <option value="2">บริษัท / นิติบุคคล</option>
            </select>
          )}
        </div>

        <div className="flex-1 overflow-auto min-h-[260px] max-h-[420px]">
          <Table>
            <TableHeader className="sticky top-0 bg-muted/95 z-10">
              <TableRow className="text-[11px]">
                <TableHead className="w-28 text-center">รหัส</TableHead>
                <TableHead>ชื่อ / รายละเอียด</TableHead>
                {showCustomerGroupFilter && <TableHead className="w-32 text-center">ประเภท</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody className="text-xs">
              {filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={showCustomerGroupFilter ? 3 : 2} className="text-center py-10 text-muted-foreground">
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
                      {it.extra && <div className="text-[11px] text-muted-foreground">{it.extra}</div>}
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
          <span className="text-[11px] text-muted-foreground">พบทั้งหมด {filtered.length} รายการ</span>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ปิดหน้าต่าง (F12)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}


interface SaveConfirmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: Arm200FormMode
  header: Arm200FormHeader
  selectedLines: Arm200BillingLine[]
  saving: boolean
  onConfirm: () => void
}

export function Arm200SaveConfirmModal({
  open,
  onOpenChange,
  mode,
  header,
  selectedLines,
  saving,
  onConfirm,
}: SaveConfirmModalProps) {
  const totalAmt = selectedLines.reduce((s, l) => s + Number(l.bill_amount || 0), 0)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 bg-blue-50/70 dark:bg-blue-950/30 border-b border-border">
          <DialogTitle className="text-sm font-bold text-blue-800 dark:text-blue-300 flex items-center gap-2">
            <Check className="w-4 h-4" />
            ยืนยันข้อมูลก่อนบันทึกใบวางบิล
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300">
            กรุณาตรวจสอบรายละเอียดใบวางบิลและใบกำกับภาษีที่เลือกก่อนยืนยันบันทึก
          </DialogDescription>
        </DialogHeader>

        <div className="p-4 space-y-3 overflow-auto text-xs">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-muted/40 p-3 rounded border border-border">
            <div>
              <span className="text-[11px] text-muted-foreground block">เลขที่ใบวางบิล</span>
              <strong className="font-mono text-blue-700">{header.display_no || "(ออกเลขอัตโนมัติ)"}</strong>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground block">วันที่วางบิล</span>
              <strong className="font-mono">{header.billing_date}</strong>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground block">รหัสลูกหนี้</span>
              <strong className="font-mono">
                {header.enable_transfer_customer && header.to_customer_code
                  ? `${header.customer_code} → ${header.to_customer_code}`
                  : header.customer_code}
              </strong>
            </div>
            <div>
              <span className="text-[11px] text-muted-foreground block">จำนวนฉบับ / ยอดรวม</span>
              <strong className="font-mono text-emerald-700">
                {selectedLines.length} ฉบับ / {formatCurrency(totalAmt)} บาท
              </strong>
            </div>
          </div>

          <div className="border rounded overflow-auto max-h-[260px]">
            <Table>
              <TableHeader className="bg-muted/80 sticky top-0">
                <TableRow className="text-[11px]">
                  <TableHead className="w-10 text-center">#</TableHead>
                  <TableHead className="w-28 text-center">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="w-20 text-center">วันที่</TableHead>
                  <TableHead className="w-24">เลขทะเบียน</TableHead>
                  <TableHead className="w-28">ส่งอู่/เคลม</TableHead>
                  <TableHead className="w-28">ใบสั่งซื้อ</TableHead>
                  <TableHead className="w-24">อ้างอิงลูกค้า</TableHead>
                  <TableHead className="w-24 text-right">ยอดวางบิล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs">
                {selectedLines.map((l, idx) => (
                  <TableRow key={`${l.invoice_no}-${idx}`}>
                    <TableCell className="text-center font-mono">{idx + 1}</TableCell>
                    <TableCell className="text-center font-mono font-bold">{l.invoice_no}</TableCell>
                    <TableCell className="text-center font-mono">{l.invoice_date}</TableCell>
                    <TableCell>{l.reg_no || "-"}</TableCell>
                    <TableCell>{l.whrep_no || "-"}</TableCell>
                    <TableCell>{l.po_no || "-"}</TableCell>
                    <TableCell className="font-mono">{l.custm_ref}</TableCell>
                    <TableCell className="text-right font-mono font-bold">{formatCurrency(l.bill_amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="bg-blue-50/50 dark:bg-blue-950/20 px-3 py-2 rounded border border-blue-200 dark:border-blue-900 flex flex-wrap justify-between items-center gap-2">
            <span className="text-xs font-semibold text-blue-800 dark:text-blue-300">
              ตัวอักษร: ( {thaiBahtText(totalAmt)} )
            </span>
            <span className="font-mono font-bold text-sm text-blue-700 dark:text-blue-300">
              ยอดวางบิลรวม: {formatCurrency(totalAmt)} บาท
            </span>
          </div>
        </div>

        <DialogFooter className="px-5 py-3 border-t border-border bg-muted/20 gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            กลับไปแก้ไข (F12)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={onConfirm}
            className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold"
          >
            {saving ? "กำลังบันทึก..." : mode === "append" ? "ยืนยันเพิ่มรายการ" : "ยืนยันบันทึกใบวางบิล"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface AddPendingModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  customerCode: string
  customerName: string
  availableInvoices: Arm200BillingLine[]
  onConfirmAdd: (selected: Arm200BillingLine[]) => void
}

export function Arm200AddPendingModal({
  open,
  onOpenChange,
  customerCode,
  customerName,
  availableInvoices,
  onConfirmAdd,
}: AddPendingModalProps) {
  const [search, setSearch] = useState("")
  const [picked, setPicked] = useState<Set<string>>(new Set())

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return availableInvoices
    return availableInvoices.filter(
      (i) => i.invoice_no.toLowerCase().includes(q) || (i.invoice_date || "").includes(q) || (i.dept_code || "").includes(q)
    )
  }, [availableInvoices, search])

  const rowId = (l: Arm200BillingLine) => `${l.fiscal_year}-${l.ref_doc_code}-${l.invoice_no}-${l.ref_seq}`

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-5 py-3 bg-slate-50 dark:bg-slate-800/80 border-b border-border">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" />
            เลือกใบกำกับภาษีค้างวางบิลเพิ่มเติม
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            ลูกหนี้: <strong>{customerCode}</strong> — {customerName}
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-2 border-b border-border flex items-center justify-between gap-3">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขที่ใบกำกับภาษี..."
            className="h-7 max-w-xs text-xs"
          />
          <div className="flex items-center gap-1.5">
            <Button type="button" variant="outline" size="sm" onClick={() => setPicked(new Set(filtered.map(rowId)))} className="h-7 text-xs">
              เลือกทั้งหมด
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setPicked(new Set())} className="h-7 text-xs">
              ยกเลิกการเลือก
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-auto min-h-[240px] max-h-[400px] p-3">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-slate-400 text-xs">
              <ShoppingCart className="w-8 h-8 mb-2 text-slate-300" />
              <span>ไม่พบใบกำกับภาษีค้างวางบิลเพิ่มเติมของลูกหนี้รายนี้</span>
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-muted/80 sticky top-0">
                <TableRow className="text-[11px]">
                  <TableHead className="w-10 text-center">เลือก</TableHead>
                  <TableHead className="w-14 text-center">แผนก</TableHead>
                  <TableHead className="w-32 text-center">เลขที่ใบกำกับ</TableHead>
                  <TableHead className="w-24 text-center">วันที่</TableHead>
                  <TableHead className="w-28 text-right">ยอดใบกำกับ</TableHead>
                  <TableHead className="w-28 text-right">ยอดวางบิล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="text-xs">
                {filtered.map((inv) => {
                  const id = rowId(inv)
                  const checked = picked.has(id)
                  return (
                    <TableRow
                      key={id}
                      onClick={() => {
                        setPicked((prev) => {
                          const next = new Set(prev)
                          if (next.has(id)) next.delete(id)
                          else next.add(id)
                          return next
                        })
                      }}
                      className={`cursor-pointer ${checked ? "bg-emerald-50/70 dark:bg-emerald-950/30" : "hover:bg-muted/40"}`}
                    >
                      <TableCell className="text-center">
                        <input type="checkbox" checked={checked} onChange={() => {}} className="w-4 h-4" />
                      </TableCell>
                      <TableCell className="text-center font-mono">{inv.dept_code || "-"}</TableCell>
                      <TableCell className="text-center font-mono font-bold text-blue-700">{inv.invoice_no}</TableCell>
                      <TableCell className="text-center font-mono">{inv.invoice_date}</TableCell>
                      <TableCell className="text-right font-mono">{formatCurrency(inv.invoice_amount)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-700">{formatCurrency(inv.bill_amount)}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>

        <DialogFooter className="px-5 py-2.5 border-t border-border bg-muted/20 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">เลือกแล้ว {picked.size} รายการ</span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
              ปิด
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={picked.size === 0}
              onClick={() => {
                const chosen = availableInvoices.filter((i) => picked.has(rowId(i))).map((i) => ({ ...i, selected: true }))
                onConfirmAdd(chosen)
                setPicked(new Set())
                onOpenChange(false)
              }}
              className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              เพิ่มเข้ารายการ ({picked.size})
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface CancelConfirmModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  displayNo: string
  saving: boolean
  errorMsg: string | null
  onConfirm: () => void
}

export function Arm200CancelConfirmModal({
  open,
  onOpenChange,
  displayNo,
  saving,
  errorMsg,
  onConfirm,
}: CancelConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            ยืนยันการยกเลิกใบวางบิล
          </DialogTitle>
          <DialogDescription className="text-xs text-slate-600 dark:text-slate-300 pt-1">
            คุณต้องการยกเลิกใบวางบิลเลขที่ <span className="font-mono font-bold text-rose-600">{displayNo}</span> และคืนสถานะใบกำกับภาษีกลับเป็นค้างวางบิลใช่หรือไม่?
          </DialogDescription>
        </DialogHeader>
        {errorMsg && (
          <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ไม่ใช่ (กลับไปหน้าเดิม)
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={onConfirm}
            className="h-7 text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
          >
            {saving ? "กำลังยกเลิก..." : "ยืนยันยกเลิกใบวางบิล"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface ReprintLookupModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  companyCode: string
  branchCode: string
  errorMsg: string | null
  onSubmitLookup: (year2d: number, billingNo: number) => void
}

export function Arm200ReprintLookupModal({
  open,
  onOpenChange,
  companyCode,
  branchCode,
  errorMsg,
  onSubmitLookup,
}: ReprintLookupModalProps) {
  const [yr, setYr] = useState(() => String(new Date().getFullYear()).slice(-2))
  const [dno, setDno] = useState("")
  const [localErr, setLocalErr] = useState<string | null>(null)

  const handleGo = () => {
    const y = parseInt(yr.trim(), 10)
    const n = parseInt(dno.trim(), 10)
    if (!y || !n) {
      setLocalErr("กรุณาระบุปี (2 หลัก) และเลขที่ใบวางบิลให้ครบถ้วน")
      return
    }
    setLocalErr(null)
    onSubmitLookup(y, n)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <Printer className="w-4 h-4 text-blue-600" />
            ค้นหาใบวางบิลเพื่อพิมพ์ซ้ำ
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            บริษัท {companyCode} · สาขา {branchCode}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          <div className="flex items-center gap-2">
            <label className="w-28 text-right font-semibold">เลขที่ใบวางบิล</label>
            <Input value={yr} onChange={(e) => setYr(e.target.value)} maxLength={2} className="w-14 h-7 text-center font-mono" />
            <span>/</span>
            <Input
              value={dno}
              onChange={(e) => setDno(e.target.value)}
              maxLength={6}
              placeholder="เช่น 010013"
              className="flex-1 h-7 font-mono"
            />
          </div>
          {(localErr || errorMsg) && (
            <div className="rounded border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{localErr || errorMsg}</span>
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} className="h-7 text-xs">
            ยกเลิก (F12)
          </Button>
          <Button type="button" size="sm" onClick={handleGo} className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white">
            พิมพ์ใบวางบิล
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
