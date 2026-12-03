"use client"

import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { AlertTriangle, Check, Printer, Search } from "lucide-react"
import { formatCurrency } from "@/lib/utils"
import { CustomerLookup, DepositDetail, ReceivableLookup } from "./types"

interface CustomerModalProps {
  open: boolean
  onClose: () => void
  onSelect: (c: CustomerLookup) => void
}

export function Crm220CustomerModal({ open, onClose, onSelect }: CustomerModalProps) {
  const [search, setSearch] = useState("")
  const [custType, setCustType] = useState<"ALL" | "1" | "2">("ALL")
  const [items, setItems] = useState<CustomerLookup[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({ customer_type: custType, limit: "50" })
        if (search.trim()) qs.set("search", search.trim())
        const res = await fetch(`/api/car/crm220c/lookups/customers?${qs}`)
        if (res.ok) {
          const data = await res.json()
          setItems(data.items || [])
        }
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, search, custType])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-blue-900 text-white">
          <DialogTitle className="text-sm font-bold">ค้นหาข้อมูลลูกค้า / ลูกหนี้</DialogTitle>
        </DialogHeader>
        <div className="p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded text-xs">
              {(
                [
                  ["ALL", "ทั้งหมด"],
                  ["1", "1 — บุคคลธรรมดา"],
                  ["2", "2 — บริษัท / นิติบุคคล"],
                ] as const
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setCustType(val)}
                  className={`px-2.5 py-1 rounded font-semibold ${
                    custType === val ? "bg-blue-700 text-white" : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <Input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="พิมพ์รหัสลูกค้า หรือชื่อ-นามสกุล..."
                className="h-7 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="max-h-[340px] overflow-auto border rounded">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100 sticky top-0">
                <TableRow>
                  <TableHead className="py-1.5 w-28">รหัสลูกค้า</TableHead>
                  <TableHead className="py-1.5">ชื่อลูกค้า</TableHead>
                  <TableHead className="py-1.5 w-28">ประเภท</TableHead>
                  <TableHead className="py-1.5 w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-6 text-slate-400">กำลังโหลด...</TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center py-6 text-slate-400">ไม่พบข้อมูล</TableCell></TableRow>
                ) : (
                  items.map((c) => (
                    <TableRow
                      key={c.customer_code}
                      onDoubleClick={() => { onSelect(c); onClose() }}
                      className="cursor-pointer hover:bg-blue-50/70"
                    >
                      <TableCell className="py-1 font-mono font-semibold">{c.customer_code}</TableCell>
                      <TableCell className="py-1">{c.customer_name}</TableCell>
                      <TableCell className="py-1 text-slate-500">
                        {c.customer_type === "1" ? "บุคคลธรรมดา" : "นิติบุคคล"}
                      </TableCell>
                      <TableCell className="py-1 text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => { onSelect(c); onClose() }}
                          className="h-6 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <Check className="w-3 h-3 mr-0.5" /> เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}


interface ReceivableModalProps {
  open: boolean
  onClose: () => void
  customerCode: string
  companyCode: string
  branchCode: string
  onSelect: (r: ReceivableLookup) => void
}

export function Crm220ReceivableModal({
  open,
  onClose,
  customerCode,
  companyCode,
  branchCode,
  onSelect,
}: ReceivableModalProps) {
  const [search, setSearch] = useState("")
  const [items, setItems] = useState<ReceivableLookup[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open || !customerCode) return
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const qs = new URLSearchParams({
          customer_code: customerCode,
          company_code: companyCode,
          branch_code: branchCode,
        })
        if (search.trim()) qs.set("search", search.trim())
        const res = await fetch(`/api/car/crm220c/lookups/receivables?${qs}`)
        if (res.ok) {
          const data = await res.json()
          setItems(data.items || [])
        }
      } finally {
        setLoading(false)
      }
    }, 150)
    return () => clearTimeout(timer)
  }, [open, customerCode, companyCode, branchCode, search])

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-blue-900 text-white">
          <DialogTitle className="text-sm font-bold">เลือกรายการค้างชำระของลูกค้า ({customerCode})</DialogTitle>
        </DialogHeader>
        <div className="p-3 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขที่ใบจอง / เลขที่เอกสาร / เลขคัสซี..."
              className="h-7 pl-8 text-xs"
            />
          </div>
          <div className="max-h-[340px] overflow-auto border rounded">
            <Table className="text-xs">
              <TableHeader className="bg-slate-100 sticky top-0">
                <TableRow>
                  <TableHead className="py-1.5">เอกสาร</TableHead>
                  <TableHead className="py-1.5">วันที่</TableHead>
                  <TableHead className="py-1.5">แผนก</TableHead>
                  <TableHead className="py-1.5">รุ่นรถ / คัสซี</TableHead>
                  <TableHead className="py-1.5 text-right">ยอดคงค้าง</TableHead>
                  <TableHead className="py-1.5 w-20 text-center">เลือก</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">กำลังโหลด...</TableCell></TableRow>
                ) : items.length === 0 ? (
                  <TableRow><TableCell colSpan={6} className="text-center py-6 text-slate-400">ไม่พบยอดค้างชำระ</TableCell></TableRow>
                ) : (
                  items.map((r, i) => (
                    <TableRow key={i} className="hover:bg-blue-50/70">
                      <TableCell className="py-1 font-mono font-semibold">
                        {r.ref_doc_code}-{r.ref_doc_no}/{r.ref_year}
                      </TableCell>
                      <TableCell className="py-1 font-mono">{r.ref_date_formatted}</TableCell>
                      <TableCell className="py-1">{r.dept_code} {r.dept_name}</TableCell>
                      <TableCell className="py-1">{r.model_name} {r.chassis_no ? `(${r.chassis_no})` : ""}</TableCell>
                      <TableCell className="py-1 text-right font-mono font-bold text-blue-700">
                        {formatCurrency(r.balance_amount)}
                      </TableCell>
                      <TableCell className="py-1 text-center">
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => { onSelect(r); onClose() }}
                          className="h-6 px-2 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                        >
                          <Check className="w-3 h-3 mr-0.5" /> เลือก
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

interface DetailViewModalProps {
  open: boolean
  onClose: () => void
  detail: DepositDetail | null
  onPrint: () => void
}

export function Crm220DetailViewModal({ open, onClose, detail, onPrint }: DetailViewModalProps) {
  if (!detail) return null
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-slate-800 text-white">
          <DialogTitle className="text-sm font-bold">
            รายละเอียดใบรับเงินเลขที่ {detail.doc_no} ({detail.status_name})
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 space-y-3 text-xs max-h-[70vh] overflow-auto">
          <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded border">
            <div><strong>บริษัท / สาขา:</strong> {detail.company_code} {detail.company_name} / {detail.branch_code} {detail.branch_name}</div>
            <div><strong>วันที่รับเงิน:</strong> {detail.doc_date_formatted}</div>
            <div><strong>ลูกค้า:</strong> {detail.customer_code} — {detail.customer_name}</div>
            <div><strong>ประเภท:</strong> {detail.voucher_type_name}</div>
            <div><strong>วิธีรับเงิน:</strong> {detail.payment_type_name} {detail.bank_code ? `(${detail.bank_code})` : ""}</div>
            <div><strong>จำนวนเงินรับ:</strong> <span className="font-mono font-bold text-emerald-700">{formatCurrency(detail.amount)} บาท</span></div>
            {detail.cheque_no && <div><strong>เลขที่เช็ค:</strong> {detail.cheque_no} ({detail.due_date_formatted})</div>}
            {detail.narration && <div className="col-span-2"><strong>หมายเหตุ:</strong> {detail.narration}</div>}
          </div>

          <div>
            <div className="font-bold mb-1">รายการตัดรับเงิน</div>
            <Table className="text-xs border">
              <TableHeader className="bg-slate-100">
                <TableRow>
                  <TableHead className="py-1 w-10 text-center">#</TableHead>
                  <TableHead className="py-1">แผนก</TableHead>
                  <TableHead className="py-1">ประเภทรายการ</TableHead>
                  <TableHead className="py-1">อ้างอิง</TableHead>
                  <TableHead className="py-1 text-right">จำนวนเงิน</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detail.items.map((it, idx) => (
                  <TableRow key={idx}>
                    <TableCell className="py-1 text-center">{idx + 1}</TableCell>
                    <TableCell className="py-1">{it.dept_code} {it.dept_name}</TableCell>
                    <TableCell className="py-1">{it.receipt_type} — {it.receipt_type_name}</TableCell>
                    <TableCell className="py-1 font-mono">{it.ref_doc_no > 0 ? `${it.ref_doc_code}-${it.ref_doc_no}` : "-"}</TableCell>
                    <TableCell className="py-1 text-right font-mono">{formatCurrency(it.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
        <DialogFooter className="px-4 py-2.5 bg-slate-50 border-t">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>ปิด</Button>
          <Button type="button" size="sm" onClick={onPrint} className="bg-blue-700 hover:bg-blue-800 text-white">
            <Printer className="w-3.5 h-3.5 mr-1" /> พิมพ์เอกสาร
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

interface CancelModalProps {
  open: boolean
  onClose: () => void
  docNo: number
  amount: number
  customerName: string
  isSubmitting: boolean
  onConfirm: () => void
}

export function Crm220CancelModal({
  open,
  onClose,
  docNo,
  amount,
  customerName,
  isSubmitting,
  onConfirm,
}: CancelModalProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 bg-rose-700 text-white">
          <DialogTitle className="text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> ยืนยันการยกเลิกใบรับเงิน
          </DialogTitle>
        </DialogHeader>
        <div className="p-4 text-xs space-y-2">
          <p>คุณต้องการยกเลิกใบรับเงินเลขที่ <strong className="font-mono text-rose-700">{docNo}</strong> ใช่หรือไม่?</p>
          <div className="bg-rose-50 border border-rose-200 rounded p-2.5 space-y-1">
            <div><strong>ลูกค้า:</strong> {customerName}</div>
            <div><strong>จำนวนเงิน:</strong> <span className="font-mono font-bold">{formatCurrency(amount)} บาท</span></div>
          </div>
          <p className="text-slate-500">ระบบจะคืนยอดค้างชำระและยกเลิกรายการลงบัญชีที่เกี่ยวข้องให้อัตโนมัติ</p>
        </div>
        <DialogFooter className="px-4 py-2.5 bg-slate-50 border-t">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>ไม่ใช่</Button>
          <Button type="button" size="sm" onClick={onConfirm} disabled={isSubmitting} className="bg-rose-600 hover:bg-rose-700 text-white">
            {isSubmitting ? "กำลังยกเลิก..." : "ยืนยันยกเลิกเอกสาร"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
